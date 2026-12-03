# Smart Poultry

Aplikasi monitoring dan kontrol kandang: frontend Vite + backend di `backend/`, tersambung ke ESP32-C3 (kontrak perangkat ada di `backend/README.md`).

Lokasi: `C:\Users\ega\chicken-coop-iot-frontend`

## Jalankan lokal

Butuh Node.js 24+. TypeScript + Vite, tanpa framework.

```text
npm install
npm run dev          # http://127.0.0.1:5173/landing.html (proxy /api -> backend :3000)
npm run build        # tsc strict + vite build -> dist/
npm run preview      # sajikan dist/
npm run typecheck    # tsc --noEmit
```

Buka `http://127.0.0.1:5173/landing.html`. Backend Fastify (`chicken-coop-iot-backend`) menyajikan `dist/` bila sudah di-build.

Tidak ada berkas `.html` di sumber: kelima kerangka halaman dibuat dari `scripts/pages.ts` (dev dan build). Animasi ayam di landing memakai `@lottiefiles/dotlottie-web` (`src/hero-lottie.ts`); aset "Chicken pecking loop" oleh Potato, Lottie Simple License.

Halaman:

- `landing.html` — landing page publik (titik masuk). Tombol mengarah ke login/pendaftaran.
- `index.html` — panel pengguna (`#/login`, `#/home`, `#/monitor`, `#/controls`, `#/camera`, `#/notifications`, `#/profile`).
- `admin.html` — panel admin (dashboard, pengguna, kandang, kontrol, notifikasi, aturan, kamera, log, pengaturan).

## Palet

Tujuh warna resmi dipakai di landing page dan panel admin:

| Warna | Nama | HEX |
| --- | --- | --- |
| | Forest Green | `#006B35` |
| | Deep Green | `#00843D` |
| | Fresh Green | `#55B82A` |
| | Vibrant Orange | `#FF8A00` |
| | Golden Yellow | `#FFB515` |
| | Cream | `#FFF4D8` |
| | White | `#FFFFFF` |

Logo: `src/assets/logo-smart-poultry.png` (asli), serta turunan transparan
`logo-smart-poultry-mark.png` dan `logo-smart-poultry-mark-256.png`.

## Fitur front-end

- Login dan pendaftaran lewat backend (sesi cookie). Tidak ada akun bawaan; admin pertama dibuat dengan `npm run seed:admin` di `backend/`.
- Panel pengguna: suhu, kelembapan, grafik 30 menit, kontrol pompa air, lampu, dan musik pada kandang yang ditautkan admin.
- Panel admin: pengguna, kandang, anggota, perangkat (API key ESP32), kontrol, riwayat 24 jam, log.
- Notifikasi, aturan, dan kamera belum tersedia di server dan ditampilkan sebagai keadaan kosong.

## Uji

```text
npm test             # node --test tests/ (membaca .ts langsung, tanpa build)
```

## Design system dan animasi

Token warna, tema, tipografi, dan gerak ada di `src/tokens.css`; animasi Lottie di `src/assets/lottie/` (dibuat oleh `npm run build:lottie`). Aturan lengkap ada di `DESIGN.md`.

