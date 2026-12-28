# Desain: Database Readiness Check, Transaksi Status Lahan, & Verifikasi E2E Full-Stack — TaniScope

- **Tanggal:** 26 Desember 2026
- **Pemilik:** Abil (Backend Laravel Rust + Verifikasi Integrasi)
- **Branch kerja:** `feat/backend-abil` (berangkat dari `upstream/dev` `544e03b`, sudah mencakup UI terbaru Fawwaz & `<TaniMap />` Dewa)
- **Ukuran pekerjaan:** Perubahan terarah (*small change* di area backend Abil + test E2E + docs, tanpa migrasi DB baru dan tanpa menyentuh file Dewa/Fawwaz).

## 1. Tujuan & Alasan (*Intent & Why*)
Menindaklanjuti 3 masukan dari Fawwaz setelah seluruh stack (Rust backend + UI Fawwaz `544e03b` + `<TaniMap />` Dewa `325072b`) tergabung di `dev`:
1. Healthcheck `/up` bawaan hanya mengecek *app boot* (tanpa koneksi DB), sehingga Docker sempat terlihat sehat padahal tabel Supabase belum dimigrasi dan halaman `/` + `/login` gagal `500`.
2. Simpan laporan scouting dan rekalkulasi status lahan saat ini berjalan sebagai dua query terpisah — bila langkah kedua gagal di tengah jalan, laporan sudah tersimpan tetapi status lahan masih lama.
3. Perlu pembuktian satu alur penuh pada versi demo yang sebenarnya (termasuk uji di browser Chromium nyata) agar yakin perubahan langsung tampil di UI dan tetap bertahan setelah refresh (F5).

## 2. Goals, Non-Goals, & Anti-Goals
- **Goals:**
  1. **Database & Migration Readiness Check (HTTP + CLI):**
     - Tambah endpoint publik **`GET /ready`** (tanpa autentikasi, tidak membocorkan kredensial/SQL raw) yang memverifikasi: (a) koneksi PostgreSQL (`SELECT 1`), (b) tabel `migrations` ada dan seluruh 9 migrasi proyek sudah dijalankan (`pending_migrations == 0`), dan (c) seluruh tabel inti (`users`, `sessions`, `fields`, `scouting_reports`, `market_prices`, `weather_cache`) tersedia. Mengembalikan `200 OK` JSON saat siap, atau `503 Service Unavailable` JSON saat DB tidak dapat dijangkau atau migrasi/tabel belum lengkap.
     - Tambah perintah CLI **`taniscope db:ready`** (exit code `0` siap, `1` belum siap) untuk cek kesiapan Supabase sebelum demo, serta perbarui `docs/API_CONTRACT.md` & `docs/DEPLOYMENT.md`.
  2. **Transaksi Atomik pada Seluruh 4 Jalur Pengubah Status Lahan (`laravel::db::transaction`):**
     - `POST /fields/{field}/scouting` (`src/http/handlers/field_scouting.rs`): `create!(ScoutingReport)` + `recalculate_field_status(field.id)` dalam 1 transaksi.
     - `PATCH /scouting/{report}/status` (`src/http/handlers/scouting_statuses.rs`): `update!(report { status })` + `recalculate_field_status(field_id)` dalam 1 transaksi.
     - `PUT /fields/{field}` (`src/http/handlers/fields.rs`): `update!(field)` + hapus `WeatherCache` (saat centroid pindah) + `recalculate_field_status(field.id)` dalam 1 transaksi.
     - Fetch cuaca live Open-Meteo (`src/services/open_meteo.rs`): `upsert_weather_cache` + `recalculate_field_status(field.id)` dalam 1 transaksi.
     - `inertia::flash(...)` tetap dijalankan setelah transaksi commit.
  3. **Verifikasi Alur Penuh Ganda (Automated Rust E2E + Live Chromium Browser):**
     - Tambah tes integrasi `tests/e2e_demo_flow.rs` mencakup skenario lengkap Fawwaz: daftar petani baru → verifikasi 0 lahan → tambah petak & laporan scouting → cek status lahan berubah otomatis → login admin → tindak lanjuti laporan (`open` → `ditindaklanjuti` → `selesai`) & edit harga pasar → verifikasi perubahan di `/`, `/map`, `/dashboard`, `/prices`.
     - Jalankan **uji browser Chromium nyata** terhadap server lokal full-stack (binary Rust + UI Fawwaz `544e03b` + `<TaniMap />` Dewa `325072b` + PostgreSQL lokal) untuk memastikan perubahan langsung tampil di UI tanpa refresh **dan tetap bertahan setelah refresh halaman (F5)**.
- **Non-Goals:**
  - Tidak mengubah `Dockerfile`, `docker-compose.yml`, `resources/js/`, maupun `resources/css/`.
  - Tidak mengganti perilaku `/up` bawaan Laravel Rust (tetap sebagai *liveness check*).
  - Tidak menambah migrasi tabel/kolom DB baru.
- **Anti-Goals:**
  - `GET /ready` tidak boleh membocorkan `DATABASE_URL`, password, nama user DB, atau stack trace mentah saat `503`.
  - Tidak boleh memanggil HTTP eksternal (Open-Meteo) di dalam transaksi DB — hanya `upsert_weather_cache` + `recalculate_field_status` yang masuk ke `laravel::db::transaction`.

## 3. Pendekatan yang Dipertimbangkan (*Approaches*)
1. **Pendekatan A — Readiness (`/ready` + `db:ready`) + Transaksi 4 Jalur + Uji E2E Otomatis & Live Browser *(Dipilih)*:** Memisahkan `/up` (liveness) dan `/ready` (DB + migrasi readiness), membungkus semua 4 jalur status lahan dalam transaksi, dan menguji penuh via Rust test + browser Chromium nyata.
2. **Pendekatan B — Minimalis (`GET /ready`, transaksi hanya di `field_scouting::store`, tes HTTP Rust saja):** *Ditolak karena* menyisakan celah non-atomik di `PATCH /scouting/{id}/status` & pindah centroid, serta belum memverifikasi langsung perilaku UI + `<TaniMap />` + refresh di browser.
3. **Pendekatan C — Mengubah `/up` bawaan & mengedit `docker-compose.yml`:** *Ditolak karena* melanggar kepemilikan folder Dewangga dan mencampur liveness dengan readiness DB.

## 4. Keputusan Teknis Utama
- **Readiness Service (`src/services/readiness.rs`):**
  - Menyimpan daftar `REQUIRED_MIGRATIONS` (9 file migrasi di `database/migrations/`, dipin dengan unit test terhadap isi direktori `database/migrations/` agar tidak pernah drift) dan `REQUIRED_TABLES` (`["users", "sessions", "fields", "scouting_reports", "market_prices", "weather_cache"]`).
  - `pub async fn check_database_readiness() -> ReadinessReport`: jalankan `SELECT 1` dengan timeout singkat; jika gagal kembalikan `ready: false, database: "unreachable"`; jika berhasil cek `to_regclass('public.migrations')` & daftar migrasi yang sudah dijalankan + `to_regclass` untuk `REQUIRED_TABLES`, lalu hitung `pending_migrations` & `missing_tables`.
  - Handler `GET /ready` (`src/http/handlers/readiness.rs`, terdaftar di `src/routes/web.rs`): `200 OK` jika `report.ready`, `503 Service Unavailable` jika tidak; tanpa memaparkan pesan error DB mentah ke publik.
  - CLI `taniscope db:ready` (`src/console/db_ready.rs`): mencetak status terstruktur dan mengembalikan exit code `0` (siap) atau `1` (belum siap).
- **Transaksi Status Lahan (`src/actions/scouting.rs` + 4 pemanggil):**
  - Bungkus `create!(ScoutingReport)` + `recalculate_field_status`, `update!(report)` + `recalculate_field_status`, `update!(field)` + delete `WeatherCache` + `recalculate_field_status`, dan `upsert_weather_cache` + `recalculate_field_status` dengan `laravel::db::transaction(async |_| { ... }).await`.
  - Pastikan Open-Meteo HTTP `client::get(...)` tetap dieksekusi **sebelum** transaksi dimulai agar koneksi DB tidak ditahan selama network I/O.

## 5. Yang Diserahkan ke Implementer
- Detail struktur JSON `ReadinessReport` (`status`, `database`, `pending_migrations`, `missing_tables`) dan pesan log `tracing::warn!` internal saat readiness gagal.
- Penulisan tes rollback atomik untuk scouting + recalculate status (memastikan bila langkah hitung ulang gagal, laporan scouting ikut ter-rollback).
- Pelaksanaan uji browser Chromium nyata dengan server lokal sementara yang dihentikan bersih setelah selesai, serta pelaporan bukti hasil uji (termasuk verifikasi sebelum & sesudah refresh).
