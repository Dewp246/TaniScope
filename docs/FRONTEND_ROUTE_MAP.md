# Peta route frontend TaniScope

Dokumen ini menjadi titik mulai untuk melanjutkan UI TaniScope. Backend mendaftarkan route di [src/routes/web.rs](../src/routes/web.rs). Kontrak props dan request ada di [API_CONTRACT.md](API_CONTRACT.md).

## Halaman dan cakupan perubahan

| URL | Akses | Komponen frontend | Perubahan utama |
| --- | --- | --- | --- |
| `/` | Publik | [Home.tsx](../resources/js/pages/Home.tsx) | Hero sawah setinggi layar, navigasi transparan, filter wilayah dan komoditas, status stok sekitar, HET, waktu pencatatan, serta perbandingan harga dengan detail saat hover, fokus, atau ketuk. |
| `/login` | Publik | [Login.tsx](../resources/js/pages/Login.tsx) | Foto sawah di desktop, form satu kolom di HP, judul Masuk dengan logo TaniScope, tautan beranda, serta Demo Petani dan Demo Admin/Penyuluh saat `demo_enabled` aktif. |
| `/register` | Publik | [Register.tsx](../resources/js/pages/Register.tsx) | Form pendaftaran petani dengan pemilih wilayah dan validasi dari Inertia. |
| `/map` | Petani dan admin | [Map.tsx](../resources/js/pages/Map.tsx), [MapSidePanel.tsx](../resources/js/components/ui/MapSidePanel.tsx) | Menu filter peta, jumlah filter aktif, detail petak, cuaca, form laporan, pilihan keparahan, dan saran penanganan. Animasi filter berjalan pada daftar lahan dengan latar peta yang stabil. |
| `/dashboard` | Petani dan admin | [Dashboard.tsx](../resources/js/pages/Dashboard.tsx), [DashboardCharts.tsx](../resources/js/components/dashboard/DashboardCharts.tsx) | Filter komoditas dan status, KPI count-up, prakiraan hujan dengan label puncak, batang status proporsional, laporan lapangan, dan ekspor. Muat data sampel dan ekspor tersedia untuk admin. |
| `/prices` | Admin | [Prices.tsx](../resources/js/pages/Prices.tsx) | Filter wilayah dan komoditas, drawer tambah atau edit harga, dialog hapus, status stok, serta tautan **Lihat harga publik** ke `/#harga-pangan`. |

## Aksi ke backend

| Dari halaman | Request | Catatan |
| --- | --- | --- |
| Masuk dan daftar | `POST /login`, `POST /login/demo`, `POST /register`, `POST /logout` | Backend di `dev` mengarahkan kedua peran demo ke `/map`. Pada server preview lokal yang dipakai untuk uji UI, Demo Admin diarahkan ke `/dashboard`. |
| Peta lahan | `POST /fields`, `PUT /fields/{field}`, `DELETE /fields/{field}`, `GET /fields/{field}/weather` | Data petak dan cuaca mengikuti kontrak Rust dan cakupan pengguna. |
| Laporan lapangan | `POST /fields/{field}/scouting`, `PATCH /scouting/{scouting_report}/status` | Status tindak lanjut diperbarui oleh admin dari panel peta atau dashboard. |
| Ringkasan | `POST /demo/seed` | Muat data sampel lewat aksi admin. Ekspor CSV dan cetak PDF dijalankan di browser. |
| Kelola harga | `POST /prices`, `PUT /prices/{market_price}`, `DELETE /prices/{market_price}` | Pengelolaan harga pasar, harga petani, HET, dan status stok oleh admin. |

## Komponen bersama

- [AppLayout.tsx](../resources/js/layouts/AppLayout.tsx) mengatur navigasi area aplikasi, menu akun, dan menu HP. Header HP menampilkan nama halaman.
- [MotionPrimitives.tsx](../resources/js/components/ui/MotionPrimitives.tsx) dan [app.tsx](../resources/js/app.tsx) mengatur animasi komponen dan transisi navigasi Inertia, termasuk Back dan Forward. [CountUpValue.tsx](../resources/js/components/dashboard/CountUpValue.tsx) menangani animasi angka. Dependensi yang digunakan adalah `motion`.
- [TaniMapAdapter.tsx](../resources/js/components/ui/TaniMapAdapter.tsx) memakai komponen WebGIS tim jika tersedia di `resources/js/components/map/TaniMap.tsx`. Adapter menampilkan peta ilustratif untuk preview UI saat komponen WebGIS belum tersedia.
- [sampleData.ts](../resources/js/data/sampleData.ts), [demoSession.ts](../resources/js/lib/demoSession.ts), dan [database/data/](../database/data/) menyediakan data serta sesi demo frontend. Data demo di browser dipakai untuk verifikasi UI.
- [Welcome.tsx](../resources/js/pages/Welcome.tsx) menyediakan jalur preview lama. Route publik `/` pada backend di `dev` merender `Home` secara langsung.

## Verifikasi dan tindak lanjut

- Jalankan `npm run types:check` dan `npm run build` untuk memeriksa frontend.
- Preview frontend diuji di Chromium pada ukuran desktop dan HP. Alur yang diuji mencakup tombol akun demo, filter, navigasi Back/Forward, grafik, count-up, dan unduh CSV.
- Uji integrasi berikutnya jalankan dengan backend Rust dan database tim, terutama alur login email, simpan dan tindak lanjut laporan, harga pasar, muat data sampel, WebGIS nyata, serta cetak PDF. Uji browser dalam preview memakai data contoh.
