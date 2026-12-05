# Panduan integrasi IoT Smart Poultry

Panduan ini mengadaptasi [dokumen integrasi PR #3 karya Hafizh Raharja](https://github.com/egafiandra/chicken-coop-iot-frontend/blob/159d546d3cdd631ad21a07fbd3c1f6c3de5d3275/docs/iot-backend.md) untuk firmware ESP32-C3 SuperMini versi 1.1.2 di [`firmware/smart_poultry/`](../firmware/smart_poultry/).

## Arsitektur

```text
Browser  --HTTPS-->  Server (Fastify + MySQL)  <--HTTPS (tiap 10 dtk)--  ESP32-C3
                                                                          |- SHT30 (I2C)
                                                                          |- Relay lampu, pompa
                                                                          `- DFPlayer Mini
```

Panel web membaca data dan mengirim perintah melalui Fastify. ESP32 menghubungi alamat server yang sama melalui koneksi keluar. Firmware versi 1.0.0 di PR #3 melayani API lokal saja. Upload versi 1.1.2 agar perangkat tersinkronisasi dengan dashboard ini.

ESP mengambil perintah saat mengirim telemetri sekitar tiap 10 detik. Setelah menjalankannya, ESP langsung mengirim konfirmasi. Konfirmasi sukses langsung memperbarui status aktuator di panel. Telemetri berikutnya tetap menjadi acuan, misalnya saat pompa mati otomatis.

## Pin

| Pin | Ke | Fungsi |
| --- | --- | --- |
| GPIO0 | Relay IN1 | Lampu 220V (fitting E27) |
| GPIO1 | Relay IN2 | Pompa celup 220V |
| GPIO6 / GPIO7 | SHT30 SDA / SCL | I2C 100 kHz, alamat `0x44` |
| GPIO20 | TX DFPlayer | ESP menerima status DFPlayer |
| GPIO21 | RX DFPlayer (lewat 1k) | ESP mengirim perintah musik |

Relay aktif LOW. Saat boot, semua relay ditulis OFF sebelum pin dijadikan OUTPUT, jadi lampu dan pompa tidak menyala sendiri.

## Siapkan server dan daftarkan perangkat

1. Jalankan Fastify dan MySQL sesuai [panduan backend](../backend/README.md). Pastikan `GET /api/v1/health` pada alamat server mengembalikan `{"ok":true}`.
2. Untuk uji firmware di LAN, jalankan backend dengan `HOST=0.0.0.0`. Sambungkan ESP32 dan laptop ke LAN yang sama. Gunakan alamat LAN laptop, misalnya `http://192.168.1.20:3000`. Alamat `127.0.0.1` pada ESP32 menunjuk ke ESP32 sendiri. Gunakan HTTP hanya di jaringan uji privat karena API key dikirim tanpa enkripsi.
3. Untuk hosting, gunakan domain HTTPS aplikasi yang dapat dijangkau ESP32. Pastikan halaman panel dan `/api/v1` tersedia pada domain itu. ESP32 dan browser dapat memakai jaringan berbeda.
4. Masuk ke `/admin` dengan akun admin. Buka **Kandang**, pilih **Tambah kandang**, lalu **Tambah perangkat** dan kaitkan perangkat ESP32 ke kandang tersebut. Salin API key saat ditampilkan. Pilih **Anggota** untuk memberi akun pengguna akses ke kandang.

## Konfigurasi dan upload firmware

1. Salin [`secrets.example.h`](../firmware/smart_poultry/secrets.example.h) menjadi `secrets.h` di folder sketch. Isi `WIFI_SSID`, `WIFI_PASS`, dan kata sandi hotspot `AP_PASS` yang unik dengan minimal 8 karakter. Bila perlu, isi juga `WIFI_SSID_2` dan `WIFI_PASS_2` untuk WiFi kedua, misalnya WiFi pengembangan di rumah.
2. Atur `SERVER_URL` ke alamat server tanpa garis miring di akhir atau path `/api/v1`. Gunakan API key dari panel untuk `DEVICE_API_KEY`. Untuk HTTPS, isi `SERVER_CA` dengan sertifikat root CA dalam format PEM yang memvalidasi sertifikat domain. Simpan `secrets.h` di laptop. File ini dikecualikan dari Git.
3. Buka `smart_poultry.ino` di Arduino IDE. Pilih **ESP32C3 Dev Module**, **USB CDC On Boot: Enabled**, dan **Partition Scheme: Huge APP**. Sketch memakai library bawaan core ESP32. Compile, lalu upload ke board.
4. Untuk DFPlayer, format microSD sebagai FAT32. Simpan empat berkas MP3 di `/mp3/0001.mp3` sampai `/mp3/0004.mp3`.

## Cek koneksi dan kontrol

1. Buka Serial Monitor pada 115200 baud. Pastikan ESP32 terhubung ke Wi-Fi dan mendapat IP. Pesan `[server] sinkronisasi gagal (401)` menunjukkan API key salah atau sudah dicabut. Untuk kegagalan koneksi, cek `SERVER_URL`, firewall saat uji LAN, dan CA serta sinkronisasi waktu NTP saat memakai HTTPS.
2. Buka **Kandang** di panel admin. Setelah ESP mengirim telemetri, perangkat tampil online dan waktu terakhir lapor terisi. Buka **Dashboard** atau **Riwayat** untuk melihat suhu dan kelembapan.
3. Uji lampu, pompa, serta lagu dan volume DFPlayer dari **Kontrol** dengan rangkaian yang aman untuk pengujian. Cek konfirmasi perintah dan perubahan status pada telemetri berikutnya. Cocokkan juga angka sensor dan status di panel pengguna yang sudah menjadi anggota kandang.
4. Jika key perlu diganti, pilih **Kunci baru** pada perangkat, lalu masukkan key itu ke `secrets.h` dan upload ulang. Key lama langsung tidak berlaku.

## WiFi dan hotspot setup

1. Saat boot, ESP memindai WiFi di sekitar dan memilih yang terdengar dengan urutan prioritas: WiFi yang disimpan lewat hotspot setup, lalu `WIFI_SSID`, lalu `WIFI_SSID_2`. Jadi ESP yang sama bisa dipakai di rumah (WiFi pengembangan) dan di kandang (WiFi utama) tanpa upload ulang. Bila tidak ada yang terdengar, ESP mencoba semuanya bergiliran.
2. **Gagal tersambung 30 detik** saat boot: ESP menyalakan hotspot `AP_SSID` (default `SmartPoultry-Setup`) dengan password `AP_PASS`.
3. **WiFi putus lebih dari 2 menit** saat berjalan: hotspot juga menyala.
4. Selama hotspot aktif:
   - Buka `http://192.168.4.1` dari HP yang tersambung ke hotspot. Halaman setup biasanya muncul otomatis (captive portal).
   - Pilih jaringan atau ketik SSID, isi password, lalu simpan. ESP menyimpan pilihan itu dan restart.
   - ESP tetap mencoba menyambung ulang setiap 30 detik, bergiliran ke semua WiFi yang dikenal. Kalau berhasil, hotspot mati sendiri.
5. Lampu, pompa, musik, sensor, dan jadwal tetap berjalan walaupun WiFi putus.
6. `POST /api/wifi/reset` menghapus WiFi tersimpan, mengembalikan ESP ke WiFi default dari `secrets.h`, lalu restart.

Setelah tersambung, ESP bisa diakses di `http://smartpoultry.local` (mDNS) atau lewat IP-nya. IP terlihat di Serial Monitor dan di `GET /api/status`.

## Logika perangkat

### Sensor SHT30
- Dibaca setiap 2 detik (single shot, high repeatability) dan dicek dengan CRC-8.
- Jika pembacaan gagal atau CRC salah, API lokal menampilkan `sensor.ok: false` dengan nilai terakhir yang tersedia. Telemetri server mengirim `null` untuk sensor tersebut.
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

## API antara server dan ESP32

Kedua endpoint ESP32 menerima JSON dan memakai header `Authorization: Bearer <DEVICE_API_KEY>`. Lihat [kontrak API backend](../backend/README.md#api-prefix-apiv1) untuk contoh lengkap body telemetri dan endpoint panel.

| Endpoint | Isi permintaan | Respons |
| --- | --- | --- |
| `POST /api/v1/device/telemetry` | `temperature_c`, `humidity_pct`, `firmware`, `rssi`, dan `actuators` berisi status `water_pump`, `lighting`, dan `music` | `commands` berisi perintah yang menunggu dan `serverTime` |
| `POST /api/v1/device/commands/:id/ack` | `{"ok":true}` atau `{"ok":false,"error":"pesan"}` setelah perintah dijalankan | ID dan status `done` atau `failed` |

Perintah yang belum diambil atau belum dikonfirmasi kedaluwarsa 60 detik setelah dibuat. Panel menampilkan status aktuator dari laporan terakhir ESP32, yaitu konfirmasi perintah atau telemetri, mana yang lebih baru. Panel mengecek status perintah tiap 1 detik. Slider volume mengirim nilai otomatis 0,4 detik setelah berhenti digeser.

## API lokal (perawatan)

Gunakan `http://smartpoultry.local` atau IP LAN ESP32 untuk perawatan dari jaringan privat. Endpoint ini memakai HTTP dan header `Authorization: Bearer <DEVICE_API_KEY>`. Firmware tidak mengaktifkan CORS. Panel hosting tetap memakai API Fastify.

Kirim parameter POST dengan `application/x-www-form-urlencoded`. Endpoint status mengembalikan versi firmware, waktu dan uptime, sensor, kondisi aktuator, pengaturan jadwal, serta info Wi-Fi. Nilai boolean menerima `1/0`, `true/false`, atau `on/off`.

| Metode dan path | Parameter | Fungsi |
| --- | --- | --- |
| `GET /api/status` | — | Baca status perangkat |
| `POST /api/lamp` | `on` | Kendalikan lampu |
| `POST /api/pump` | `on`, `seconds` opsional (1–600) | Kendalikan pompa dengan timer |
| `POST /api/pump/config` | `maxS` (1–600) | Atur durasi bawaan pompa |
| `POST /api/music` | `on`, `track` (1–4), `volume` (0–100), semua opsional | Kendalikan DFPlayer |
| `POST /api/schedule` | `target` (`lamp` atau `music`), pengaturan opsional `enabled`, `on` dan `off` (HH:MM) | Atur jadwal perangkat |
| `POST /api/all-off` | — | Matikan semua aktuator |
| `POST /api/wifi/reset` | — | Hapus Wi-Fi tersimpan dan restart ESP32 |

```bash
curl --fail-with-body -H "Authorization: Bearer $DEVICE_API_KEY" http://smartpoultry.local/api/status
```

## Batasan

- Jadwal lampu/musik dan lama pompa (`pump.maxS`) hanya bisa diatur lewat API lokal; panel web belum punya halamannya.
- Permintaan ke server menunggu koneksi dan hasil HTTP. Keduanya punya timeout 4 detik. Timer pompa bisa terlambat saat server tidak merespons.
- Pelampung toren mekanis tidak terbaca, jadi status air dan pakan tidak ada.
- Firmware versi 1.1.2 sudah dikompilasi dan belum diuji di perangkat asli.
