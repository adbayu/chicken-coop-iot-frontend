# Design direction: Smart Poultry

Status: UI pengguna untuk prototipe front-end. Identitas final dan detail koneksi IoT menyusul.

## Design Read

Aplikasi operasional mobile-first untuk pengguna kandang ayam. Prioritasnya membaca suhu, kelembapan, pakan, air, dan status perangkat dengan cepat. Bahasa visual memakai hijau hutan dan warna netral hangat, dengan aksen khusus pada status air dan pencahayaan.

Dials: ENERGY 2 / RHYTHM 2 / MOTION 2.

Beranda memakai foto ayam berlisensi CC0 sebagai titik fokus, lalu ringkasan sensor dan menu cepat. Foto lokal dari arsip Stitch tetap dipakai pada halaman Kontrol dan Kamera; pratinjau kamera tetap diberi status belum terhubung. Pada ponsel, navigasi bawah tetap terlihat; pada layar lebar, navigasi pengguna berada di sisi kiri dan area konten menggunakan lebar yang tersedia.

## Design system

Sumber tunggal: [`src/tokens.css`](src/tokens.css). Komponen tidak menulis hex; mereka memakai token `--ds-*`.

**Tiga lapis.** (1) Primitif: 7 warna resmi, skala tipografi, radius, jarak, gerak. (2) Semantik: `--ds-canvas`, `--ds-surface*`, `--ds-ink*`, `--ds-primary*`, status, data grafik, sidebar; nilainya berganti per tema. (3) Alias: tiap permukaan memetakan nama lamanya ke token (`user-theme.css`, blok `:root` di `landing.css`, `eggs.css`, `kandang.css`). Panel admin punya salinan sendiri di `src/admin/styles.css`; kesamaannya dijaga `tests/tokens.test.ts`.

**Palet resmi.** Forest `#006B35` · Deep `#00843D` · Fresh `#55B82A` · Orange `#FF8A00` · Gold `#FFB515` · Cream `#FFF4D8` · White. Fresh/Orange/Gold hanya untuk isian, titik, dan penanda di kanvas terang, bukan teks.

**Tema.** Dipilih lewat atribut yang sudah dipakai tiap permukaan, tanpa JS tambahan:

| Tema | Landing / halaman interaktif | Panel pengguna | Admin |
|---|---|---|---|
| Siang (default) | `data-theme="siang"` | siang / terang | aurora |
| Sore | `data-theme="sore"` | `data-time-period="sore"` + terang | `sore` |
| Malam | `data-theme="malam"` | `data-color-mode="dark"` | `night` |

Kanvas: siang Cream `#FFF4D8`, sore `#FFE9B8`, malam `#0A1A11`. Kartu putih (`#FFFFFF` / `#FFFCF2` / `#0F2418`). Sidebar Forest, penanda aktif Gold.

**Aksi utama.** Siang/sore: Forest + teks krem (6.1:1). Malam: Fresh Green + teks gelap `#0F2A1B` (6.0:1); krem di atas Fresh hanya 2.3:1 sehingga tidak dipakai. Hover: `--ds-primary-hover`; chip kecil di atas isian primary: `--ds-primary-chip`.

**Data grafik.** Suhu = oranye (`--ds-data-temp`), kelembapan = hijau (`--ds-data-humidity`), pakan = Forest/Fresh (`--ds-data-feed`). Sama di landing, panel pengguna, dan admin. Di tema terang dipakai varian lebih gelap agar garis ≥ 3:1.

**Kontras.** Teks ≥ 4.5:1 di semua tema, termasuk di atas `--ds-canvas-2`, status, sidebar, toast, dan keadaan aktif. Dijaga `tests/tokens.test.ts`. Titik pemisah dekoratif (`·`) dikecualikan.

**Tipografi.** Plus Jakarta Sans; `--ds-fs-2xs` 10px (label, lantai terkecil), 11, 12, 13 (isi), 15, 18, 24, 32px. Lantai 10px berlaku di landing dan panel pengguna (panel admin yang padat belum, masih 8–9.5px di 93 aturan).

**Bentuk.** Radius `--ds-r-sm` 6 · md 8 · lg 11 · xl 14 (kartu) · 2xl 18 · pill 99. Kartu 1px, bayangan tipis. Jarak kelipatan 4 (`--ds-s-1…8`). Gerak: `--ds-ease`, 160ms (kontrol) / 300ms (tema).

**Ilustrasi.** Kandang, panel kontrol, dan not musik di `src/assets/kandang-ayam/clean/` sudah dipetakan ke hijau merek (sebelumnya biru, di luar palet). Foto tetap apa adanya.

### Animasi Lottie

Pustaka: [lottie-web](https://github.com/airbnb/lottie-web) 5.13.0 build **light** (SVG saja, MIT, 47 KB gzip) dari npm, dimuat malas sebagai chunk terpisah hanya bila halaman memakai animasi (tiap JSON animasi juga chunk sendiri).

- Animasi dibuat oleh [`scripts/build-lottie.ts`](scripts/build-lottie.ts) → `src/assets/lottie/*.json` (3–5 KB per berkas; kanvas 64×64, 30 fps, 2 dtk berulang; frame 0 = pose diam). Ubah generator lalu jalankan `npm run build:lottie`.
- Warna bentuk diberi kelas `lt-*` yang dipetakan ke token di [`src/lottie.css`](src/lottie.css), jadi animasi otomatis ikut siang/sore/malam dan tetap di palet.
- Dua mode ([`src/lottie.ts`](src/lottie.ts)): `state` (berputar saat aktif, mis. valve terbuka, lampu menyala) dan `hover` (sekali saat kartu di-hover/fokus atau pertama terlihat). `prefers-reduced-motion` hanya menampilkan frame 0. Ikon SVG biasa tetap tampil bila pustaka/JSON gagal dimuat.
- Dipakai di: kontrol panel pengguna (valve, lampu, musik) dan landing (6 kartu fitur + 3 toggle demo).
- Menambah animasi: tambah fungsi di generator, jalankan `npm run build:lottie`, pasang `lottieSlot('nama', …)` atau `data-lottie="nama"`. `tests/lottie.test.ts` menolak JSON basi, larik keyframe yang rusak (penyebab NaN), kelas warna tak dikenal, dan nama yang tak ada berkasnya.

## Product scope

- Front-end ini hanya untuk role pengguna. Halaman dan panel admin tidak termasuk.
- Login/pendaftaran adalah prototipe lokal: memakai hash PBKDF2 jika Web Crypto tersedia; tanpa Web Crypto, mode demo tidak memverifikasi kata sandi. Tombol pratinjau demo membuka aplikasi tanpa kredensial. Tidak untuk autentikasi produksi.
- Navigasi ponsel memakai tab bawah untuk Beranda, Monitoring, Kontrol, Kamera, Notifikasi, dan Profil. Layar lebar memakai sidebar.
- Monitoring menampilkan suhu, kelembapan, status pakan, valve air, dan lampu.
- Valve memiliki kontrol buka/tutup. Lampu menggunakan satu mode tetap: merah + warm white, tanpa pemilih warna.
- Musik klasik memiliki toggle dan input volume angka, tanpa slider.
- Kamera hanya menampilkan foto pratinjau statis dengan label belum terhubung. YOLO, sensor berat/debit, dan riwayat tidak ditampilkan pada versi ini.
- Badge DEMO tunggal menandai fixture data pada semua halaman. Badge lain yang mengulang label demo tidak digunakan.
- Jam mengikuti waktu lokal perangkat dan diperbarui berkala. Periode otomatis: Siang 06:00–16:59, Sore 17:00–19:59, Malam 20:00–05:59. Sore memakai warna hangat; malam memakai palet Nocturne.
- Preferensi tema Otomatis, Terang, atau Gelap disimpan lokal. Tombol Dark Mode mengubah mode saat ini; kontrol Otomatis mengembalikan pergantian tema berdasarkan jam.

## Interaction decisions

- Toggle memakai nama kontrol tetap, `aria-pressed`, dan warna state yang tenang supaya keadaan aktif mudah dikenali.
- Siklus waktu adalah otomatis secara default; pratinjau jam tidak mengubah data sensor. Dark Mode adalah preferensi tampilan lokal, bukan status perangkat.
- Notifikasi dapat ditandai satu per satu atau sekaligus. Profil pengguna dapat diedit dan disimpan ke state halaman.
- Nilai sensor berasal dari fixture untuk mencoba layout. Detail threshold, validasi, dan kontrak backend menunggu spesifikasi perangkat.
