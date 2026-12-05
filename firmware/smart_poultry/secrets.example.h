// Salin file ini menjadi secrets.h (di folder yang sama), lalu isi.
// secrets.h tidak ikut di-commit (lihat .gitignore).
#pragma once

// WiFi utama yang dicoba pertama kali
#define WIFI_SSID "isi-ssid"
#define WIFI_PASS "isi-password"

// WiFi kedua (opsional), mis. WiFi pengembangan. ESP memilih WiFi yang terdengar;
// bila keduanya terdengar, WiFi utama didahulukan. Hapus dua baris ini bila tidak dipakai.
#define WIFI_SSID_2 ""
#define WIFI_PASS_2 ""

// Hotspot setup yang muncul jika WiFi lama tidak tersambung
#define AP_SSID "SmartPoultry-Setup"
#define AP_PASS "isi-minimal-8-karakter"

// Server Smart Poultry, tanpa garis miring di akhir.
// Produksi: https://domain-anda. Uji lokal: http://192.168.x.x:3000
#define SERVER_URL "https://isi-domain"
// API key perangkat: panel admin > Kandang > Tambah perangkat (tampil sekali)
#define DEVICE_API_KEY "isi-api-key"
// Sertifikat root CA server dalam format PEM (untuk Let's Encrypt: ISRG Root X1).
// Wajib bila SERVER_URL memakai https.
#define SERVER_CA R"PEM(
-----BEGIN CERTIFICATE-----
isi-sertifikat
-----END CERTIFICATE-----
)PEM"
