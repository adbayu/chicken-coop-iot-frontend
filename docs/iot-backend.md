# Perangkat IoT Smart Poultry (ESP32-C3)

Firmware: `firmware/smart_poultry/`. Berasal dari PR #3 (Hafizh Raharja), disesuaikan agar tersambung ke server.

## Arsitektur

```text
Browser  --HTTPS-->  Server (Fastify + MySQL)  <--HTTPS (tiap 10 dtk)--  ESP32-C3
                                                                          |- SHT30 (I2C)
                                                                          |- Relay lampu, pompa
                                                                          `- DFPlayer Mini
```

ESP yang menghubungi server, jadi tidak perlu IP publik atau satu jaringan dengan browser.
Kontrak `/api/v1/device/*` ada di `backend/README.md`. ESP mengambil perintah saat mengirim telemetri sekitar tiap 10 detik.
Setelah menjalankan perintah, ESP langsung mengirim konfirmasi. Status aktuator terbaru ikut pada telemetri berikutnya.

## Pin

| Pin | Ke | Fungsi |
| --- | --- | --- |
| GPIO0 | Relay IN1 | Lampu 220V (fitting E27) |
| GPIO1 | Relay IN2 | Pompa celup 220V |
| GPIO6 / GPIO7 | SHT30 SDA / SCL | I2C 100 kHz, alamat `0x44` |
| GPIO20 | TX DFPlayer | ESP menerima status DFPlayer |
| GPIO21 | RX DFPlayer (lewat 1k) | ESP mengirim perintah musik |

Relay aktif LOW. Saat boot, semua relay ditulis OFF sebelum pin dijadikan OUTPUT, jadi lampu dan pompa tidak menyala sendiri.

## Menyiapkan firmware

1. Salin `firmware/smart_poultry/secrets.example.h` menjadi `secrets.h` di folder yang sama, lalu isi SSID dan password WiFi kandang. File `secrets.h` ada di `.gitignore` dan tidak boleh di-commit.
2. Di Arduino IDE, pilih board `ESP32C3 Dev Module` dan set `Tools > USB CDC On Boot: Enabled`.
3. Upload `firmware/smart_poultry/smart_poultry.ino`. Tidak perlu library tambahan.
4. Isi microSD (FAT32) dengan `/mp3/0001.mp3` sampai `/mp3/0004.mp3`, berupa MP3 asli (bukan M4A/AAC yang hanya diberi akhiran `.mp3`).

## WiFi dan hotspot setup

1. Saat boot, ESP mencoba WiFi tersimpan. Jika belum ada, ESP memakai `WIFI_SSID` dan `WIFI_PASS` dari `secrets.h`.
2. **Gagal tersambung 30 detik** saat boot: ESP menyalakan hotspot `AP_SSID` (default `SmartPoultry-Setup`) dengan password `AP_PASS`.
3. **WiFi putus lebih dari 2 menit** saat berjalan: hotspot juga menyala.
4. Selama hotspot aktif:
   - Buka `http://192.168.4.1` dari HP yang tersambung ke hotspot. Halaman setup biasanya muncul otomatis (captive portal).
   - Pilih jaringan atau ketik SSID, isi password, lalu simpan. ESP menyimpan pilihan itu dan restart.
   - ESP tetap mencoba menyambung ulang ke WiFi lama setiap 30 detik. Kalau berhasil, hotspot mati sendiri.
5. Lampu, pompa, musik, sensor, dan jadwal tetap berjalan walaupun WiFi putus.
6. `POST /api/wifi/reset` menghapus WiFi tersimpan, mengembalikan ESP ke WiFi default dari `secrets.h`, lalu restart.

Setelah tersambung, ESP bisa diakses di `http://smartpoultry.local` (mDNS) atau lewat IP-nya. IP terlihat di Serial Monitor dan di `GET /api/status`.

## Logika perangkat

### Sensor SHT30
- Dibaca setiap 2 detik (single shot, high repeatability) dan dicek dengan CRC-8.
- Jika gagal dibaca atau CRC salah, `sensor.ok` menjadi `false` dan nilai terakhir tetap dikirim.
- SHT30 sudah dikalibrasi pabrik. Kalau dibandingkan dengan termometer lain selisihnya konsisten, tambahkan offset di `readSensor()`.

### Lampu (relay CH1)
- ON atau OFF manual dari panel (lewat server).
- Jadwal opsional `onTime`–`offTime`, contohnya 17:00–22:00. Jadwal boleh melewati tengah malam, misalnya 18:00–06:00.

### Pompa (relay CH2)
- Setiap kali dinyalakan, pompa **mati otomatis** setelah `seconds` detik. Jika `seconds` tidak diisi, dipakai `pump.maxS` (default 60 detik).
- Batas keras sekali jalan adalah 600 detik, untuk mencegah pompa celup menyala kering terlalu lama.
- Pompa sengaja **tidak** punya jadwal otomatis. Isi ulang air ditangani pelampung toren yang mekanis.

### Musik (DFPlayer)
- `track` 1–4 memutar `/mp3/000N.mp3`.
- Lagu diulang terus selama musik ON. Musik berhenti hanya lewat perintah OFF atau jadwal.
- Volume web 0–100 dipetakan ke 0–30 DFPlayer. Default 100 (volume penuh).
- Lagu dan volume terakhir disimpan, jadi tetap sama setelah ESP restart.
- Jadwal opsional, contohnya 06:00–09:00.

### Jadwal
- Waktu diambil dari NTP (WIB, UTC+7) setelah WiFi tersambung. Jika jam belum tersedia (`time: null`), jadwal tidak berjalan.
- Jadwal hanya bertindak **saat jendela waktu berubah** (masuk atau keluar jendela). Perintah manual di tengah jendela tetap dihormati sampai pergantian jendela berikutnya.
- Setelah jadwal diubah lewat API, status jendela saat itu langsung diterapkan.
- Jadwal disimpan di flash (Preferences) dan bertahan setelah restart.

### Keamanan saat boot
Semua relay mulai dalam keadaan OFF dan musik berhenti. Lagu, volume, `pump.maxS`, dan jadwal dibaca dari flash.

## Server

1. Panel admin > Kandang: tambah kandang, lalu tambah perangkat. Salin API key (tampil sekali).
2. Isi `SERVER_URL`, `DEVICE_API_KEY`, dan `SERVER_CA` di `secrets.h`. Di Arduino IDE pilih board `ESP32C3 Dev Module`, `USB CDC On Boot: Enabled`, dan `Partition Scheme: Huge APP` (wajib, ukuran sketch melebihi skema default), lalu upload.
3. Serial Monitor menampilkan `[server] ...` bila sinkronisasi gagal (401 = API key salah, angka negatif = tidak tersambung atau sertifikat ditolak).

## API lokal (perawatan)

`http://smartpoultry.local/api/status|lamp|pump|pump/config|music|schedule|all-off|wifi/reset`.
Semua wajib header `Authorization: Bearer <DEVICE_API_KEY>` dan tanpa CORS, sehingga halaman web lain di jaringan yang sama tidak bisa menggerakkan relay.

```bash
curl -H "Authorization: Bearer $KEY" http://smartpoultry.local/api/status
curl -H "Authorization: Bearer $KEY" -d "on=1&seconds=30" http://smartpoultry.local/api/pump
```

## Batasan

- Jadwal lampu/musik dan lama pompa (`pump.maxS`) hanya bisa diatur lewat API lokal; panel web belum punya halamannya.
- Permintaan ke server bersifat blocking (batas 4 detik). Saat server tidak merespons, timer pompa bisa terlambat beberapa detik.
- Pelampung toren mekanis tidak terbaca, jadi status air dan pakan tidak ada.
- Firmware versi 1.1.1 sudah dikompilasi dan belum diuji di perangkat asli.
