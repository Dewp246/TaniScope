# Panduan Kolaborasi Tim & Alur GitHub — TaniScope

Dokumen ini menjadi aturan main resmi agar **Fawwaz**, **Dewangga**, dan **Abil** bisa bekerja paralel menuju deadline **29 Desember 2026** tanpa *merge conflict*, saling menimpa file, atau merusak integrasi database & deployment.

---

## 1. Pembagian Kepemilikan Folder & Batasan Per Orang

### A. Fawwaz Wijdan (Ketua — Frontend UI + Desain DB)
- **Area / Folder Milik Fawwaz:**
  - `resources/js/pages/` *(seluruh halaman: `/`, `/login`, layout `/map`, `/dashboard`, `/prices`)*
  - `resources/js/layouts/`
  - `resources/js/components/ui/`
  - `resources/js/components/dashboard/` *(KPI cards, Recharts, tabel scouting, export CSV/PDF)*
  - `resources/css/` & konfigurasi Tailwind *(design tokens: `#F5EFE3`, `#5C6F2B`, `#DE802B`, `#D8C9A8`)*
  - `database/data/` *(data mentah JSON: 10–15 poligon sawah sampel & data harga awal)*
- **✅ BOLEH:**
  - Mengatur tampilan global (navbar, sidebar, *side drawer* termasuk estimasi omzet/countdown panen & tombol *Share ke WhatsApp*, KPI card, grafik Recharts, tombol export CSV + `@media print`, dan `manifest.json` PWA ringan).
  - Mendesain skema tabel, menyiapkan data sampel GeoJSON, dan memantau/mengecek isi data melalui Supabase Dashboard.
  - Memanggil komponen peta buatan Dewangga (`<TaniMap />`) di halaman `/` dan `/map`.
  - Mereview dan menggabungkan (*merge*) Pull Request ringan ke branch `dev`.
- **❌ JANGAN:**
  - Mengedit file di dalam `resources/js/components/map/` *(area Dewangga)* atau `src/` *(area Abil)*.
  - **Mengubah struktur kolom/tabel langsung dari tombol UI Supabase** setelah proyek berjalan — karena Laravel Rust menggunakan *compile-time typed models*, semua perubahan skema wajib melalui migration milik Abil.
  - Push langsung ke branch `main` atau mengubah `Dockerfile` / `docker-compose.yml` / konfigurasi ZimaOS.

---

### B. Dewangga Arka Putra (Frontend WebGIS + Deploy & Infra)
- **Area / Folder Milik Dewangga:**
  - `resources/js/components/map/` *(komponen Leaflet `preferCanvas`, `leaflet-draw`, `@turf/area` & `@turf/centroid`, layer warna status, toggle Satelit ↔ OSM Ringan, tombol GPS Lokasi Saya, pin Field Scouting, legenda peta)*
  - `Dockerfile`, `.dockerignore`, `docker-compose.yml`, serta konfigurasi **ZimaOS** & **Cloudflare Tunnel**
  - **Gatekeeper branch `main`** *(rilis & deployment)*
- **✅ BOLEH:**
  - Membangun dan menyempurnakan seluruh interaksi peta (`<TaniMap />`: render poligon, klik poligon, gambar poligon + hitung luas otomatis, toggle mode hemat kuota, GPS *Lokasi Saya*, drop pin scouting) secara terisolasi lewat *props* & *callback* (`onSelectField`, `onCreateField`, `onDropPin`).
  - Mengatur build produksi Docker, menjalankan container di ZimaOS, mengatur Cloudflare Tunnel, dan merge `dev` → `main` saat versi siap deploy.
  - Menambahkan environment variable baru untuk kebutuhan produksi lalu memperbarui `.env.example`.
- **❌ JANGAN:**
  - Mengedit layout global, dashboard Recharts, atau CSS global di luar styling khusus Leaflet *(agar tidak bentrok dengan Fawwaz)*.
  - Mengedit kode Rust di `src/`, `Cargo.toml`, `Cargo.lock`, atau `database/migrations/` *(area Abil)*.
  - Mengubah nama *props* komponen `<TaniMap />` tanpa memberi tahu Fawwaz terlebih dahulu.

---

### C. Muhammad Fahriz Abiliansyah / Abil (Backend — Laravel Rust & Migrations)
- **Area / Folder Milik Abil:**
  - `src/` *(seluruh kode Rust: routing, middleware, auth/RBAC, handlers Inertia, models, kompresi HTTP & caching aset, integrasi Open-Meteo, logika rekomendasi mitigasi)*
  - `database/migrations/` & `database/seeders/`
  - `Cargo.toml`, `Cargo.lock`, `build.rs`
- **✅ BOLEH:**
  - Membuat & mengubah migrations, models, dan seeders (mengambil data mentah dari `database/data/` buatan Fawwaz).
  - Membangun autentikasi (`petani`, `admin`) + *Quick Demo Login*, endpoint CRUD lahan/scouting/harga, caching Open-Meteo, dan tombol *Muat Data Sampel*.
  - Mengatur nama route dan struktur data (*Inertia props*) sesuai kontrak yang sudah disepakati di [PRD.md](./PRD.md) dan [API_CONTRACT.md](./API_CONTRACT.md).
- **❌ JANGAN:**
  - Mengedit file frontend di `resources/js/` dan `resources/css/` *(kecuali placeholder minimal saat initial setup Hari ke-1)*.
  - **Mengganti nama field / key JSON di Inertia props secara sepihak** (misalnya mengganti `area_ha` menjadi `luas_ha`) tanpa konfirmasi ke Fawwaz & Dewangga.
  - Mengedit `Dockerfile` / `docker-compose.yml` / konfigurasi ZimaOS tanpa koordinasi dengan Dewangga, atau push langsung ke `main`.

---

## 2. 5 Aturan Emas Anti-Bentrok

1. **Kunci *Dependency* npm Ringan di Hari ke-1**
   Install seluruh package frontend utama (`leaflet`, `leaflet-draw`, `@turf/area`, `@turf/centroid`, `recharts`, `lucide-react`) dalam **1 commit awal** di branch `dev`. Hindari `@turf/turf` utuh dan library PDF berat (`jsPDF`/`html2canvas`) demi performa HP petani. Setelah itu, siapa pun yang perlu menambah package baru **wajib konfirmasi di grup tim** lebih dulu agar `package-lock.json` tidak bentrok.
2. **Satu Sumber Perubahan Struktur DB**
   Fawwaz boleh merancang skema dan melihat data lewat Supabase Dashboard, tetapi **hanya Abil** yang boleh mengubah struktur tabel lewat `database/migrations/`. Dilarang menambah/mengubah/menghapus kolom langsung lewat UI Supabase.
3. **Kunci Kontrak Data (*Inertia Props & `<TaniMap />`*)**
   Gunakan nama field bahasa Inggris `snake_case` persis seperti di bagian 10 [PRD.md](./PRD.md) (`area_ha`, `commodity`, `status`, `geojson`, `farmer_price_per_kg`, dll.) sehingga frontend bisa langsung jalan memakai *dummy data* tanpa menunggu backend selesai 100%.
4. **Dilarang Commit File `.env`**
   `.env` wajib terdaftar di `.gitignore`. Jika ada variabel environment baru (misal `DATABASE_URL`, `APP_URL`), tulis **nama key-nya saja** di `.env.example`, lalu bagikan nilai aslinya lewat jalur pribadi tim.
5. **Sinkronisasi Rutin ke `dev` Minimal 1× Sehari**
   Jangan menumpuk perubahan di branch masing-masing sampai H-1. Gabungkan ke `dev` setiap malam agar konflik atau error integrasi langsung ketahuan dan cepat dibereskan.

---

## 3. Struktur Branch & Alur GitHub

### Daftar Branch
| Branch | Fungsi | Aturan |
| :--- | :--- | :--- |
| `main` | Versi stabil siap deploy ke **ZimaOS** | **Hanya Dewangga** yang merge `dev` → `main`. Dilarang push langsung. |
| `dev` | Branch integrasi harian seluruh tim | Semua Pull Request fitur mengarah ke `dev`. |
| `feat/ui-fawwaz` | Branch kerja Fawwaz (UI, pages, DB data) | Rutin `git pull origin dev` setiap pagi. |
| `feat/map-dewangga` | Branch kerja Dewangga (WebGIS Leaflet) | Rutin `git pull origin dev` setiap pagi. |
| `chore/deploy-dewangga` | Branch kerja Dewangga (Docker & ZimaOS) | Khusus file deploy & infra. |
| `feat/backend-abil` | Branch kerja Abil (Laravel Rust & DB) | Rutin `git pull origin dev` setiap pagi. |

### Alur Perintah Git Harian
```bash
# 1. Pindah ke branch masing-masing dan tarik pembaruan terbaru dari dev
git checkout feat/nama-branch-kamu
git pull origin dev

# 2. Setelah selesai mengerjakan 1 bagian kecil
git status
git add <file-area-kamu>
git commit -m "feat(map): tambah filter komoditas dan status lahan"
git push origin feat/nama-branch-kamu

# 3. Buat Pull Request di GitHub dari branch kamu -> dev
#    Cek tidak ada file milik anggota lain yang ikut berubah, lalu merge ke dev.
```

### Konvensi Pesan Commit Singkat
- `feat(ui): ...` — Fitur/tampilan baru (Fawwaz)
- `feat(map): ...` — Fitur peta/WebGIS baru (Dewangga)
- `feat(api): ...` — Handler, model, atau integrasi backend (Abil)
- `db(migration): ...` — Perubahan migration/seeder (Abil)
- `chore(deploy): ...` — Docker, ZimaOS, atau CI/CD (Dewangga)
- `fix(...): ...` — Perbaikan bug
- `docs: ...` — Pembaruan dokumen `docs/`

---

## 4. Checklist Kickoff Day 1 (24 Desember 2026)

### Fawwaz
- [ ] Buat project **Supabase PostgreSQL**.
- [ ] Salin connection string **Session Pooler (port `5432`)** — **bukan** Transaction Pooler (port `6543`) — lalu kirim secara pribadi ke Abil & Dewangga.
- [ ] Buat repository GitHub `TaniScope` dan undang Dewangga & Abil sebagai collaborator.
- [ ] Buat wireframe cepat 3 layar di Figma (`/`, `/map`, `/dashboard`) dengan palet `#F5EFE3`, `#5C6F2B`, `#DE802B`, `#D8C9A8`.
- [ ] Mulai kumpulkan 10–15 poligon sawah sampel ke `database/data/`.

### Abil
- [ ] Pastikan lokal terpasang **Rust `1.99+`**, **Node.js**, **Git**, dan **Laravel CLI**.
- [ ] Jalankan `laravel new taniscope --rust`, konfigurasi `.env.example`, pastikan `.env` ada di `.gitignore`.
- [ ] Push initial commit ke branch `main`, lalu buat branch `dev` dari `main`.
- [ ] Install dependency frontend awal yang ramping dalam 1 commit di `dev` (`leaflet`, `leaflet-draw`, `@turf/area`, `@turf/centroid`, `recharts`, `lucide-react`) + konfigurasi code-splitting Vite.
- [ ] Buat migration untuk 5 tabel (`users`, `fields`, `scouting_reports`, `market_prices`, `weather_cache`) dan seeder 2 akun demo (`petani@taniscope.id` & `admin@taniscope.id`).

### Dewangga
- [ ] Clone repo dan pastikan `laravel dev` berjalan lancar di lokal (menggunakan `DATABASE_URL` port `5432`).
- [ ] Siapkan `Dockerfile` multi-stage (Node build Vite → Rust `cargo build --release` → `debian:bookworm-slim`) dan `.dockerignore`.
- [ ] **Penting:** Build Docker image di **laptop**, jangan jalankan `cargo build --release` langsung di Intel NUC ber-HDD.
- [ ] Uji jalankan container awal di **ZimaOS** (`restart: unless-stopped`) dan sambungkan HTTPS via **Cloudflare Tunnel**.
- [ ] Aktifkan **Restore on AC Power Loss → Power On** di BIOS Intel NUC (untuk mitigasi mati lampu).
