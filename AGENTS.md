# AGENTS.md — Panduan AI Coding Agent untuk TaniScope

File ini adalah instruksi wajib bagi setiap AI coding assistant yang bekerja di repositori **TaniScope**.

## 1. Ringkasan Proyek & Tech Stack
- **Produk:** TaniScope — WebGIS Pertanian Presisi & Transparansi Harga Pangan (adaptasi OneSoil untuk Indonesia).
- **Model Akses:** `guest` (publik read-only di `/`), `petani` (login — kelola lahan sendiri), `admin` (login — Admin / Penyuluh Dinas, kelola seluruh lahan, tindak lanjut scouting, & CRUD harga pasar/HET).
- **Stack:**
  - Backend: **Laravel Rust** (`laravel/rust-framework`, Tokio + Axum)
  - Bridge: **Inertia.js** (tanpa REST API/CORS terpisah)
  - Frontend: **React + Vite + Tailwind CSS**
  - WebGIS: **Leaflet.js + `leaflet-draw` + `Turf.js`** (basemap Esri World Imagery)
  - Chart: **Recharts**
  - Database: **Supabase PostgreSQL**
  - Cuaca: **Open-Meteo API** (di-cache di tabel `weather_cache`)
  - Deployment: **Docker multi-stage** di **ZimaOS (Intel NUC i5-5010U, RAM 8 GB, HDD)** + **Cloudflare Tunnel**

## 2. Referensi Wajib Sebelum Mengubah Kode
Selalu baca dokumen terkait sebelum mengimplementasikan fitur:
- [docs/PRD.md](./docs/PRD.md) — Ruang lingkup fitur (`F-01` s.d. `F-08`), sitemap 5 halaman, timeline.
- [docs/ERD.md](./docs/ERD.md) — Skema 5 tabel PostgreSQL, relasi, constraint, dan contoh `JSONB`.
- [docs/BUSINESS.md](./docs/BUSINESS.md) — Rumus bisnis, ambang cuaca Open-Meteo, matriks mitigasi scouting, aturan HET, & RBAC.
- [docs/API_CONTRACT.md](./docs/API_CONTRACT.md) — Daftar route, TypeScript interfaces, kontrak Inertia props, dan `<TaniMap />`.
- [docs/COLLABORATION.md](./docs/COLLABORATION.md) — Kepemilikan folder & aturan Git.
- [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) — Konfigurasi Docker & ZimaOS.

## 3. Peta Kepemilikan Folder (Jangan Lintas Area Tanpa Diminta)
| Pemilik | Folder / File |
| :--- | :--- |
| **Fawwaz** (Ketua — UI + Desain DB) | `resources/js/pages/`, `resources/js/layouts/`, `resources/js/components/ui/`, `resources/js/components/dashboard/`, `resources/css/`, `database/data/` |
| **Dewangga** (WebGIS + Deploy) | `resources/js/components/map/`, `Dockerfile`, `.dockerignore`, `docker-compose.yml` |
| **Abil** (Backend Rust + DB) | `src/`, `database/migrations/`, `database/seeders/`, `Cargo.toml`, `Cargo.lock`, `build.rs` |

Jangan mengubah file di luar area anggota tim yang sedang meminta tugas, kecuali diminta secara eksplisit atau dibutuhkan untuk integrasi kecil yang sudah dikonfirmasi.

## 4. Aturan Teknis Wajib

### A. Database & Supabase
- **WAJIB** menggunakan connection string **Supabase Session Pooler (port `5432`)**. **JANGAN** gunakan Transaction Pooler (port `6543`) karena driver SQL Rust menggunakan *prepared statements*.
- **Semua perubahan skema DB WAJIB melalui `database/migrations/`** (area Abil). Jangan menginstruksikan atau melakukan perubahan kolom langsung via UI Supabase karena Laravel Rust menggunakan *compile-time typed models*.
- Simpan geometri poligon pada kolom `fields.geojson` dengan tipe **`JSONB`** (bukan PostGIS geometry kecuali ada keputusan tim baru).

### B. Kontrak Data & `<TaniMap />`
- Pertahankan penamaan field bahasa Inggris `snake_case` secara ketat sesuai [docs/API_CONTRACT.md](./docs/API_CONTRACT.md): `id`, `user_id`, `name`, `region`, `commodity`, `planting_date`, `estimated_harvest_date`, `area_ha`, `estimated_yield_ton`, `farmer_price_per_kg`, `status`, `geojson`, `centroid_lat`, `centroid_lng`, `issue_type`, `severity`, `recommendation`, `avg_farmer_price`, `market_price`, `het_price`, `stock_status`, dll.
- Jangan mengubah *signature props* komponen `<TaniMap />` (`fields`, `scoutingReports`, `mode`, `selectedFieldId`, `onSelectField`, `onCreateField`, `onDropPin`) tanpa memperbarui `docs/API_CONTRACT.md` dan memberi tahu tim.

### C. Design System & Palet Warna
Gunakan palet resmi TaniScope:
- Background / Warm Ivory: `#F5EFE3`
- Primary / Olive Green / Status `sehat`: `#5C6F2B`
- Accent / Harvest Orange / CTA / Status `waspada`: `#DE802B`
- Surface sekunder & border / Warm Sand: `#D8C9A8`
- Teks utama / Dark Olive Charcoal: `#232B14`
- Teks sekunder / Muted Olive Gray: `#5E6452`
- Danger / Terracotta Red / Status `kritis` & early warning: `#C94A38`

**Jangan** gunakan hitam murni `#000000` atau hijau neon generik.

### D. Keamanan & RBAC
- Validasi otorisasi **wajib di backend Rust**, bukan hanya menyembunyikan tombol di frontend:
  - `guest`: hanya read-only di `/` dan halaman auth.
  - `petani`: hanya boleh mengedit/menghapus lahan dengan `fields.user_id == auth_user.id`.
  - `admin`: akses penuh semua lahan, ubah status laporan scouting, CRUD `market_prices`, dan trigger `/demo/seed`.
- Simpan password sebagai `password_hash` (bcrypt/argon2).
- **Jangan pernah** meng-commit `.env`, credential Supabase, atau API key.

### E. Ketahanan API Eksternal (Open-Meteo)
- Pengambilan data cuaca **wajib lewat backend Rust** dan disimpan di `weather_cache`.
- Terapkan TTL cache (`WEATHER_CACHE_TTL_MINUTES`, default 360 menit) serta *graceful fallback* ke data cache terakhir / data sampel bila Open-Meteo timeout atau rate-limit agar demo lomba tidak pernah gagal.

### F. Build, Dependency, & Deployment
- **Jangan** menjalankan `cargo build --release` langsung di Intel NUC ber-HDD; build Docker image dilakukan di laptop dev lalu dijalankan di ZimaOS.
- Jangan menambah dependency `npm` atau `cargo` tanpa alasan jelas — tim mengunci dependency utama di Hari ke-1 untuk menghindari konflik `package-lock.json` / `Cargo.lock`.
- Jangan push langsung ke branch `main`; integrasi harian dilakukan di branch `dev`.
