# TaniScope · Handoff frontend

Buka **TaniScope Organic Modern.figcraft** di FigCraft, lalu pilih halaman **WebGIS • Desktop & mobile**. Di situ ada beranda, akun, alur petani, dan alur penyuluh untuk desktop dan HP. Untuk mencoba navigasi, buka flow **Demo desktop** atau **Demo ponsel** di mode Prototype.

## Acuan build

- **PRD.md** memuat kebutuhan fitur, cakupan peran, dan kontrak data. Frontend menggunakan React, Inertia, Tailwind, Leaflet, dan Recharts sesuai PRD.
- **FigCraft** memuat tampilan terbaru. Pakai frame di halaman WebGIS untuk implementasi. Halaman Komponen berisi varian logo dan state tombol.
- **DESIGN.md** memuat panduan awal. Untuk detail yang sudah direvisi seperti navbar, logo, login, filter, dan grafik, ikuti visual di FigCraft.
- **assets/** berisi logo asli untuk latar gelap, versi untuk latar terang, dan foto ilustrasi hero. Ukuran kotak logo di mockup sekitar 188 × 37 px di desktop dan 148 × 29 px di HP. Pertahankan aspek rasio aset.
- **preview/** berisi beranda desktop, peta HP, dan panel filter HP.

## Bagian yang akan dibangun

| Route | Tampilan |
| --- | --- |
| `/` | Foto hero, navbar transparan, peta ketersediaan pangan, ringkasan stok dan harga di dekat peta, lalu tabel dan grafik dua batang untuk setiap komoditas |
| `/login`, `/register` | Login desktop dengan foto dan form terbagi dua, login HP satu kolom, form akun biasa, Demo Petani, dan Demo Admin/Penyuluh |
| `/map` | Peta petak, filter, gambar lahan, detail cuaca, dan laporan lapangan. Filter HP terbuka dari tombol hamburger **Filter peta** |
| `/dashboard` | KPI, prakiraan hujan, distribusi status, estimasi panen, dan tindak lanjut laporan sesuai peran |
| `/prices` | Daftar harga per wilayah dan komoditas, formulir harga, HET, dan status stok untuk admin |

Nominal harga, prakiraan, dan batas wilayah di mockup adalah contoh. Panel filter dan navigasi bisa dipakai untuk meninjau alur di FigCraft. Penerapan filter ke data, penyimpanan form, dan autentikasi dikerjakan saat integrasi.
