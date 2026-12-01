# Smart Poultry

Front-end aplikasi kandang untuk pengguna. Project berdiri sendiri, belum tersambung ke backend, kamera, sensor, atau ESP.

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

- Login dan pembuatan akun pengguna tersedia di front-end. Tidak ada email/kata sandi bawaan. Akun demo tersimpan lokal; jika Web Crypto tersedia, kredensial memakai hash PBKDF2. Pada koneksi tanpa Web Crypto, kata sandi tidak diverifikasi. Tombol pratinjau demo membuka aplikasi tanpa kredensial. Bukan autentikasi produksi.
- Beranda memakai foto ayam yang dilisensikan CC0, serta ringkasan suhu, kelembapan, pakan, valve air, dan jumlah ayam.
- Kontrol buka/tutup valve, lampu dengan mode tetap merah + warm white, dan musik klasik.
- Pengaturan volume musik melalui input angka.
- Halaman Kontrol dan Kamera memakai foto Stitch lokal; Kamera tetap berstatus belum terhubung. Tanpa YOLO.
- Notifikasi dengan aksi tandai dibaca dan profil pengguna yang bisa diperbarui.
- Navigasi bawah pada ponsel, navigasi samping pada layar lebar.
- Jam lokal 24 jam diperbarui berkala. Tema otomatis mengikuti Siang/Sore/Malam; pilihan Terang/Gelap manual dan preferensi tersimpan lokal.

Jumlah awal 12 ekor dan angka contoh untuk suhu, kelembapan, serta notifikasi tersedia agar tampilan dapat dicoba. Badge DEMO menandai data tersebut.

## Uji

```text
npm test             # node --test tests/ (membaca .ts langsung, tanpa build)
```

## Design system dan animasi

Token warna, tema, tipografi, dan gerak ada di `src/tokens.css`; animasi Lottie di `src/assets/lottie/` (dibuat oleh `npm run build:lottie`). Aturan lengkap ada di `DESIGN.md`.

Detail backend dan koneksi perangkat dapat ditambahkan setelah spesifikasi sistem IoT diterima. Repo AquSmartPonik hanya menjadi referensi tampilan dan tidak diubah.
