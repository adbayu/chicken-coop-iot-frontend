# Rancangan Backend Smart Poultry

Status: **P0 diimplementasikan** di repo `chicken-coop-iot-backend` (lihat "Catatan implementasi P0"). Dibuat 2026-12-01.
Sumber: frontend repo ini (`src/state.mjs`, `src/admin/state.mjs`, `src/auth-*.mjs`) dan
daftar alat IoT (spreadsheet "Alat IoT", 13 item, per 30/11).

## 1. Ringkasan sistem

```
 [ESP32-C3 + SHT30 + JSN-SR04T + relay + DFPlayer]
        |  HTTPS (WiFi), API key per perangkat
        v
 [Backend API (Node.js)] <---- HTTPS, cookie sesi ----> [Frontend statis: landing / index / admin]
        |
   [PostgreSQL]
```

Satu ESP32-C3 per kandang. ESP mengirim telemetri berkala dan mengambil perintah
yang tertunda. Frontend tidak pernah bicara langsung ke ESP; semua lewat backend
(supaya ada otentikasi, role, dan audit log).

## 2. Pemetaan perangkat keras ke data

| Alat (sheet) | Data / perintah di backend | Field frontend yang diisi |
|---|---|---|
| SHT30 (I2C) | `temperature_c`, `humidity_pct` | `telemetry.temperatureC`, `humidityPercent`, grafik tren, riwayat sensor |
| JSN-SR04T | `feed_distance_cm` → dihitung `feed_level_pct` dan `feed_available` | `feedAvailable`, `feedLevelPercent` |
| Relay ch1 + ball valve DN25 220V | perintah `water_valve` on/off, status balik | `controls.waterValve`, `actuators.waterValve` |
| DFPlayer + microSD + speaker | perintah `music` play/stop, `track` (0001.mp3…), `volume` 0–100 (ESP memetakan ke 0–30) | `controls.music`, `musicVolume` |
| ESP32-C3 | heartbeat, firmware, RSSI | `devices[].status`, `lastHeartbeat`, `firmware` |
| Relay ch2–4 | cadangan | — |

**Kesenjangan frontend vs alat (perlu keputusan tim):**

- **Lampu** ada di UI (merah + warm white) tetapi **tidak ada di daftar alat**. Bisa
  memakai relay ch2 (+ lampu 220V) — perlu ditambahkan ke sheet.
- **Kamera / YOLO** ada di UI, tidak ada alat. Backend menyediakan tabel `cameras`
  saja; stream dan model ditunda.
- **Sensor berat / telur** (`eggs.html`, "Telur & berat") tidak ada alat (tidak ada load cell/HX711).
  Di rancangan ini dianggap input manual oleh pengguna.
- **Debit air 0.7 L/menit** di UI tidak terukur (tidak ada flow sensor). Backend hanya
  menyimpan status buka/tutup; debit jangan ditampilkan sebagai data nyata.

## 3. Stack yang disarankan

- **Node.js 20+ + Fastify** (frontend sudah ESM murni, tim cukup satu bahasa).
- **PostgreSQL** (sudah dipakai di proyek lain; time-series cukup dengan tabel biasa +
  index `(device_id, recorded_at)` untuk skala 1–10 kandang).
- **Protokol ESP: HTTPS REST** (polling). Lebih sederhana dari MQTT untuk 1 ESP.
  Upgrade ke MQTT (Mosquitto) jika latensi kontrol > 10 detik terasa mengganggu
  atau perangkat > ~20.
- Frontend tetap statis, disajikan oleh backend yang sama (satu origin → cookie
  sesi aman tanpa CORS).

## 4. Otentikasi dan role

### Pengguna manusia

- Daftar / login email + kata sandi. Hash **argon2id** (atau bcrypt cost 12) di server.
  `auth-demo.mjs` (PBKDF2 di browser + localStorage) diganti panggilan API.
- Sesi: tabel `sessions`, token acak 32 byte, dikirim sebagai cookie
  `HttpOnly; Secure; SameSite=Lax`, masa berlaku 7 hari, diperpanjang saat aktif.
  Logout menghapus baris sesi. (Dipilih ketimbang JWT: bisa dicabut langsung saat
  admin menonaktifkan user.)
- Proteksi CSRF: SameSite=Lax + cek header `Origin` untuk method non-GET.
- Rate limit login: 5 gagal / 15 menit per email+IP.
- Reset kata sandi: ditunda (butuh email). Sementara admin bisa set ulang.

### Role (sesuai frontend: `admin`, `pengguna`)

| Aksi | admin | pengguna |
|---|---|---|
| Lihat dashboard, telemetri, riwayat kandang | semua kandang | hanya kandang yang dia anggota |
| Kontrol valve / lampu / musik | semua | kandang miliknya |
| Notifikasi: baca, tandai dibaca | semua | miliknya |
| Ubah profil sendiri | ya | ya |
| Kelola user (tambah, ubah role, nonaktifkan) | ya | tidak |
| Kelola kandang & perangkat, buat API key ESP | ya | tidak |
| Ubah aturan otomasi (ambang, jadwal) | ya | tidak |
| Lihat audit log | ya | tidak |

Akses per kandang lewat tabel `coop_members` (bukan `users.coopId` tunggal), supaya
satu user bisa memegang lebih dari satu kandang. Pendaftaran mandiri selalu
menghasilkan role `pengguna` tanpa kandang; admin yang menautkan ke kandang.
Admin pertama dibuat lewat perintah seed (`npm run seed:admin`), bukan lewat UI.

### Perangkat (ESP32)

- Setiap perangkat punya **API key** acak, ditampilkan sekali saat admin membuat
  perangkat, disimpan di DB sebagai hash SHA-256.
- ESP mengirim `Authorization: Bearer <device-key>`. Key terikat ke satu `device_id`
  dan satu kandang; ESP tidak bisa menulis data kandang lain.
- Admin bisa memutar (rotate) / mencabut key.

## 5. Skema database (PostgreSQL)

```sql
users        (id uuid pk, name, email unique, phone, password_hash, role text check (role in ('admin','pengguna')),
              active bool default true, created_at, last_active_at)
sessions     (id text pk /*hash token*/, user_id fk, expires_at, created_at, ip, user_agent)
coops        (id uuid pk, name, location, flock_count int, status text /*aktif|nonaktif*/, created_at)
coop_members (coop_id fk, user_id fk, primary key (coop_id, user_id))
devices      (id uuid pk, coop_id fk, name, type text /*esp|sensor|actuator|camera*/, api_key_hash,
              firmware, last_seen_at, rssi int, created_at)
telemetry    (id bigserial pk, device_id fk, coop_id fk, recorded_at timestamptz,
              temperature_c numeric(4,1), humidity_pct numeric(4,1),
              feed_distance_cm numeric(5,1), feed_level_pct smallint, feed_available bool)
              -- index (coop_id, recorded_at desc)
actuator_state (coop_id fk, actuator text /*water_valve|lighting|music*/, on bool,
              params jsonb /*{volume, track, mode}*/, reported_at, primary key (coop_id, actuator))
commands     (id bigserial pk, coop_id fk, actuator, payload jsonb, status text
              /*pending|sent|done|failed|expired*/, requested_by fk users null /*null = otomasi*/,
              created_at, sent_at, done_at, error text)
rules        (coop_id fk, kind text /*temperature|humidity|feed|water_valve|lighting|music*/,
              enabled bool, config jsonb, updated_by, updated_at, primary key (coop_id, kind))
alerts       (id bigserial pk, coop_id fk, level text /*info|peringatan|kritis*/, title, detail,
              created_at, acknowledged_by, acknowledged_at)
notifications(id bigserial pk, user_id fk, coop_id fk, kind, title, message, read bool, created_at)
cameras      (id uuid pk, coop_id fk, name, stream_url, active bool)   -- placeholder
egg_logs     (id bigserial pk, coop_id fk, user_id fk, count int, cracked int, weight_g numeric, note, logged_at)
audit_log    (id bigserial pk, actor_id fk null, action, target_type, target_id, detail jsonb, created_at)
```

`rules.config` mengikuti bentuk di `src/admin/state.mjs`, contoh:
`temperature {min:24,max:32}`, `water_valve {openBelow:60}`, `lighting {onTime:'17:00',offTime:'22:00'}`.

Retensi: telemetri mentah 90 hari; riwayat kalender (`buildSensorHistory`) dihitung
dari agregat per jam (query `date_trunc('hour', ...)`), tidak perlu tabel terpisah dulu.

## 6. API

Semua respons JSON. Prefix `/api/v1`. Error: `{ "error": { "code", "message" } }`.

### Auth
| Method | Path | Akses | Catatan |
|---|---|---|---|
| POST | `/auth/register` | publik | `{name,email,phone,password}` → role `pengguna` |
| POST | `/auth/login` | publik | set cookie sesi |
| POST | `/auth/logout` | login | |
| GET | `/auth/me` | login | `{user, coops[]}` |
| PATCH | `/auth/me` | login | ubah profil (`updateProfile`) |
| POST | `/auth/me/password` | login | ganti kata sandi, cabut sesi lain |

### Pengguna (frontend `index.html`)
| Method | Path | Isi |
|---|---|---|
| GET | `/coops/:id/dashboard` | model `getHomeDashboardModel`: telemetri terakhir, status aktuator, jumlah ayam, unread |
| GET | `/coops/:id/telemetry?from&to&bucket=6m\|1h` | grafik tren & riwayat |
| GET | `/coops/:id/history/:date` | data satu hari (bentuk `buildSensorHistory`) |
| POST | `/coops/:id/actuators/:actuator` | `{on, volume?, track?, mode?}` → buat `commands` (202 + id) |
| GET | `/commands/:id` | status perintah (pending/done/failed) |
| GET | `/notifications` · POST `/notifications/:id/read` · POST `/notifications/read-all` | |
| GET/POST | `/coops/:id/eggs` | catatan telur manual |

### Admin (`admin.html`)
| Method | Path |
|---|---|
| GET/POST | `/admin/users` · PATCH `/admin/users/:id` (role, active, kandang) |
| GET/POST | `/admin/coops` · PATCH `/admin/coops/:id` · PUT `/admin/coops/:id/members` |
| GET/POST | `/admin/devices` · PATCH `/admin/devices/:id` · POST `/admin/devices/:id/rotate-key` |
| GET/PUT | `/admin/coops/:id/rules/:kind` |
| GET | `/admin/alerts` · POST `/admin/alerts/:id/ack` |
| GET | `/admin/summary` (KPI dashboard, padanan `summarize`) |
| GET | `/admin/audit-log?cursor` |
| GET/POST/PATCH | `/admin/cameras` |

### Perangkat (ESP32)
| Method | Path | Isi |
|---|---|---|
| POST | `/device/telemetry` | `{temperature_c, humidity_pct, feed_distance_cm, actuators:{water_valve, music:{on,volume,track}}, firmware, rssi}` → respons berisi `commands[]` tertunda |
| POST | `/device/commands/:id/ack` | `{ok, error?}` |

Satu request per siklus: ESP kirim telemetri, sekaligus menerima perintah. Interval
**10 detik** (perintah kontrol terasa dalam ≤10 dtk), telemetri disimpan tiap
**60 detik** (backend membuang sampel di antaranya kecuali nilai berubah signifikan).

### Realtime ke browser
Server-Sent Events `GET /api/v1/coops/:id/stream` (telemetri baru, status perintah,
notifikasi). Fallback: polling `dashboard` tiap 15 dtk. Tidak perlu WebSocket.

## 7. Logika di backend

- **Level pakan**: `feed_level_pct = clamp((empty_cm - distance) / (empty_cm - full_cm))`.
  `empty_cm`/`full_cm` disimpan di `rules.feed.config` (kalibrasi per wadah). Jarak
  < 25 cm = zona buta JSN-SR04T → tandai pembacaan tidak valid.
- **Mesin aturan** (jalan tiap telemetri masuk + cron tiap menit untuk jadwal):
  - suhu/kelembapan di luar `min/max` → `alerts` + `notifications` (dedup 30 menit).
  - pakan < ambang / `feed_available=false` → notifikasi "Pakan habis".
  - `water_valve.openBelow` (jika enabled) → buat perintah valve otomatis.
  - jadwal lampu/musik `onTime/offTime` (zona waktu Asia/Jakarta).
- **Perangkat offline**: `last_seen_at` > 60 dtk → status `offline`, > 5 menit → alert kritis.
- **Keamanan valve**: perintah yang tidak di-ack dalam 60 dtk → `expired`; UI menampilkan
  status dari `actuator_state` (laporan ESP), **bukan** dari perintah. Firmware: jika
  koneksi ke server hilang > 10 menit, ESP menutup valve (relay mati = tertutup, sesuai sheet).
- Setiap aksi admin & kontrol aktuator → `audit_log`.

## 8. Perubahan di frontend (saat integrasi)

- Tambah `src/api.mjs` (fetch wrapper, `credentials: 'same-origin'`).
- `auth-flow.mjs` / `auth-demo.mjs` / `account-storage.mjs`: ganti localStorage dengan
  `/auth/*`. Tombol "pratinjau demo" dipertahankan sebagai mode offline.
- `state.mjs` & `admin/state.mjs` tetap sebagai reducer; data awal diambil dari API,
  field `simulated: true` dihapus saat data datang dari server.
- Badge "IoT belum terhubung" diganti status nyata dari `devices.last_seen_at`.

## 9. Struktur repo backend (usulan)

```
chicken-coop-iot-backend/
  src/server.mjs            Fastify + static frontend
  src/db/migrations/*.sql
  src/auth/                 register, login, sesi, guard role
  src/routes/{user,admin,device}.mjs
  src/rules/engine.mjs      evaluasi aturan + jadwal
  firmware/                 sketsa Arduino ESP32-C3 (HTTP client, SHT30, JSN-SR04T, relay, DFPlayer)
  tests/
```

## 10. Tahapan

1. **P0**: auth + role + users/coops/devices + `/device/telemetry` + dashboard pengguna
   (suhu, kelembapan, pakan) + kontrol valve & musik.
2. **P1**: mesin aturan, alert, notifikasi, SSE, audit log, halaman admin tersambung.
3. **P2**: lampu (setelah alat ditambah), catatan telur, kamera, reset password via email,
   MQTT bila perlu.

## 11. Catatan implementasi P0

Beda dari rancangan di atas, disengaja agar jalan di laptop tanpa install DB:

- **SQLite (`node:sqlite`)**, bukan PostgreSQL. SQL dijaga sederhana; pindah sebelum deploy multi-instance.
- **scrypt** (bawaan Node) untuk hash kata sandi, bukan argon2 (hindari dependensi native).
- Sesi berlaku tetap 7 hari (tidak diperpanjang otomatis).
- Kalibrasi pakan disimpan di kolom `coops.feed_empty_cm` / `feed_full_cm`, belum di tabel `rules`.
- Semua sampel telemetri disimpan (belum ada penyaringan per 60 detik).

## 12. Pertanyaan terbuka

1. Lampu: tambah ke daftar alat (relay ch2) atau hapus dari UI?
2. Hosting: server sendiri / VPS / panel? (memengaruhi HTTPS ke ESP — ESP32-C3 butuh
   sertifikat root CA di firmware).
3. Satu pengguna = satu kandang, atau bisa banyak?
4. Halaman telur & berat: input manual cukup, atau akan ada load cell?
