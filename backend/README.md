# Smart Poultry Backend (P0)

Backend untuk [chicken-coop-iot-frontend](https://github.com/egafiandra/chicken-coop-iot-frontend).
Rancangan lengkap: `BACKEND-DESIGN.md` di repo frontend.

Isi P0: otentikasi (sesi cookie), role `admin`/`pengguna`, kelola pengguna/kandang/perangkat,
endpoint telemetri ESP32-C3, dashboard pengguna, kontrol pompa air, lampu, dan musik, audit log.

## Jalankan

Butuh Node.js 24+ dan Docker untuk MySQL lokal. Salin `.env.example` ke `.env`, isi sandi MySQL, dan set `ADMIN_EMAIL=admin@kandang.test` sebelum menjalankan perintah dari folder `backend/`.

```
npm ci
docker compose up -d                      # MySQL 8.4 di 127.0.0.1:3306, database smart_poultry + smart_poultry_test
npm run build                             # tsc -> dist/ (wajib sebelum start/seed)
npm run seed:admin                       # sandi acak -> data/admin-credentials.txt
npm start                                 # http://127.0.0.1:3000
npm test                                  # memakai smart_poultry_test (isinya dikosongkan)
```

Tabel dibuat otomatis saat server mulai (`src/schema.sql`). Lihat [panduan integrasi ESP32](../docs/iot-backend.md) untuk mendaftarkan perangkat dan menyiapkan firmware.

Server juga menyajikan frontend hasil build dari `../dist` (jalankan `npm run build` di folder induk)
(`http://127.0.0.1:3000/`), jadi cookie sesi satu origin.

| Env | Default | Keterangan |
|---|---|---|
| `DATABASE_URL` | wajib | `mysql://user:pass@host:3306/db` |
| `DATABASE_URL_TEST` | wajib untuk test | database khusus test, isinya dikosongkan tiap test |
| `DB_ALLOW_PUBLIC_KEY` | `false` | `true` hanya untuk MySQL lokal tanpa TLS; di server pakai TLS |
| `PORT` / `HOST` | `3000` / `127.0.0.1` | `HOST=0.0.0.0` agar ESP di LAN bisa akses |
| `FRONTEND_DIR` | `../dist` | hasil `npm run build` frontend |
| `NODE_ENV` | — | `production` = cookie `Secure` (wajib HTTPS) |
| `TRUST_PROXY` | `false` | `true` jika di belakang reverse proxy (IP untuk rate limit) |
| `APP_TZ` | `Asia/Jakarta` | zona waktu jadwal lampu |
| `AUTOMATION` | aktif | `off` mematikan tick peringatan offline + jadwal lampu (mis. bila ada lebih dari satu instance server) |

## Checklist produksi

- `NODE_ENV=production` (cookie `Secure` + HSTS), wajib HTTPS.
- `TRUST_PROXY=true` di belakang reverse proxy, agar rate limit memakai IP asli.
- Teruskan header `Host` publik dan sajikan halaman serta `/api/v1` dari origin HTTPS yang sama. Verifikasi login setelah deploy.
- `DB_ALLOW_PUBLIC_KEY` jangan `true`; DB di host lain harus lewat TLS.
- Build: `npm ci && npm run build` di folder induk dan di `backend/`; start: `npm start` dari `backend/`.

## API (prefix `/api/v1`)

Error selalu `{ "error": { "code", "message" } }`.

**Auth** — `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`,
`PATCH /auth/me`, `POST /auth/me/password`

**Pengguna (anggota kandang / admin)** — `GET /coops/:id/dashboard`,
`GET /coops/:id/telemetry?from&to&limit&bucket` (bucket detik = rata-rata per selang, rentang maks. 93 hari),
`POST /coops/:id/actuators/water_pump` `{on}`, `POST /coops/:id/actuators/lighting` `{on}`,
`POST /coops/:id/actuators/music` `{on, volume?, track?}`, `GET /commands/:id`, `GET /coops/:id/activity`,
`GET /coops/:id/eggs?from&to`, `PUT|DELETE /coops/:id/eggs/:date` `{eggCount, note?, feedKg?, eggKg?, version}`,
`PATCH /coops/:id/flock` `{flockCount, expected}`, `GET|POST /coops/:id/flock-events` `{date, kind: mati|afkir|tambah, count, note?, expected}`,
`GET /coops/:id/rules`, `PUT /coops/:id/rules` (admin), `GET /coops/:id/alerts?status=open|all`

**Admin** — `GET|POST /admin/users`, `PATCH /admin/users/:id`, `GET|POST /admin/coops`,
`PATCH /admin/coops/:id`, `PUT /admin/coops/:id/members` `{userIds}`, `GET|POST /admin/devices`,
`PATCH|DELETE /admin/devices/:id`, `POST /admin/devices/:id/rotate-key`, `PUT /admin/users/:id/coops` `{coopIds}`,
`GET /admin/logs?from&to&coopId&actorId&category&before&limit` (log gabungan perubahan + perintah alat; `actorId=system` = jadwal),
`GET /admin/eggs?from&to&coopId` (telur + mutasi populasi semua kandang), `GET /admin/alerts?status&coopId`, `GET /admin/audit-log`

**Aturan & peringatan** — tiap kandang punya batas suhu/kelembapan, batas offline (menit), dan jadwal lampu
(maks. 4 jendela `{on, off}` HH:MM). Tanpa aturan tersimpan dipakai bawaan: suhu maks. 32°C, offline 5 menit.
Peringatan suhu/kelembapan dievaluasi tiap telemetri (dengan histeresis 0,5°C / 2%); offline dan jadwal lampu
oleh tick 20 detik di proses server. Perintah jadwal tercatat dengan `requested_by = NULL`.

**ESP32** (header `Authorization: Bearer <apiKey>`; key tampil sekali saat perangkat dibuat)

```
POST /device/telemetry
{ "temperature_c": 28.4, "humidity_pct": 67, "firmware": "v0.1.0", "rssi": -60,
  "actuators": { "water_pump": { "on": false }, "lighting": { "on": true }, "music": { "on": true, "volume": 45, "track": 1 } } }
-> { "commands": [ { "id": 1, "actuator": "water_pump", "on": true } ], "serverTime": "..." }

POST /device/commands/:id/ack   { "ok": true }   atau   { "ok": false, "error": "..." }
```

Kirim tiap ~10 detik. Jalankan perintah, lalu ack. Perintah yang tidak diambil/di-ack
dalam 60 detik otomatis `expired`. Status aktuator di dashboard = laporan ESP terakhir,
bukan perintah. Volume 0–100 dipetakan ESP ke 0–30 (DFPlayer).

Perangkat keras mengikuti sheet "Alat IoT": ESP32-C3, SHT30 (suhu/kelembapan), relay 4 channel
(CH2 pompa celup, satu channel lampu), DFPlayer Mini (musik). Sensor level pakan JSN-SR04T dan valve
dihapus; air diatur pelampung mekanis sehingga levelnya tidak terbaca dan tidak ada di API.

Upgrade dari skema lama: `docker compose down -v && docker compose up -d` (tabel lama punya kolom pakan
dan CHECK `water_valve`; `CREATE TABLE IF NOT EXISTS` tidak mengubahnya).

## Batasan P0

- Rate limit login di memori proses (reset saat restart, tidak dibagi antar instance).
- Peringatan tampil di aplikasi (Notifikasi); belum dikirim ke Telegram/WhatsApp/push.
- Belum ada: SSE, kamera.
- Frontend memakai API ini (`src/api.ts`).
