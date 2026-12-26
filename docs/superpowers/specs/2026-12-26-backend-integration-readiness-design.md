# Desain: Backend Integration & Deploy Readiness — TaniScope

- **Tanggal:** 26 Desember 2026
- **Pemilik:** Abil (Backend Laravel Rust + DB)
- **Branch kerja:** `feat/backend-abil` (berangkat dari `upstream/dev` `ff1e84d`)
- **Ukuran pekerjaan:** Perubahan terarah (*small change* lintas 7 file backend + test + docs, tanpa migrasi skema DB baru).

## 1. Tujuan & Alasan (*Intent & Why*)
Setelah PR #4 (fondasi backend) dan commit `ff1e84d` (seluruh 6 halaman UI + dataset sampel baru dari Fawwaz) masuk ke `dev`, kita berada di H-3 deadline lomba (29 Desember 2026). Tujuan paket ini adalah memastikan backend siap **terintegrasi mulus dengan UI baru Fawwaz** sekaligus **bebas blocker saat dideploy ke ZimaOS + Cloudflare Tunnel**, tanpa menyentuh file milik Dewangga (`Dockerfile`, `docker-compose.yml`) maupun UI Fawwaz.

## 2. Goals, Non-Goals, & Anti-Goals
- **Goals:**
  1. Menyelaraskan seeder demo (`POST /demo/seed` & `db:seed`) agar membaca `database/data/fields_sample.json`, `market_prices_sample.json`, dan `scouting_reports_sample.json` milik Fawwaz (dengan fallback aman ke `fields.json`/built-in).
  2. Mengarahkan **Demo Admin (`POST /login/demo` role `admin`)** ke `/dashboard` (Demo Petani tetap ke `/map`).
  3. Mengamankan runtime produksi di balik **Cloudflare Tunnel + Docker healthcheck** (`trust_proxies(["*"])`, `trust_hosts` mencakup `APP_URL` + subdomain + `127.0.0.1` + `localhost`, serta pembaruan `.env.example` memakai `SERVER_HOST=0.0.0.0` & `SERVER_PORT=8000`).
  4. Menambahkan penanda non-breaking `source: "open-meteo" | "fallback"` di `weather_cache.payload_json` agar UI dapat membedakan prakiraan live vs cuaca contoh.
  5. Membereskan 4 minor backend tersisa (`estimated_harvest_date >= planting_date`, cache `immutable` khusus `/build/assets/`, otorisasi admin sebelum validasi di `/prices` & `/scouting/{id}/status`, hapus `src/http/handlers/welcome.rs`), memperketat test Inertia dengan `.component(...)`, dan memverifikasi integrasi penuh (Rust backend + UI Fawwaz + PostgreSQL lokal).
  6. Memperbarui `docs/DEPLOYMENT.md` & `docs/API_CONTRACT.md` serta menyiapkan catatan siap kirim untuk Dewangga (Docker `SERVER_HOST`/`SERVER_PORT` & tag `rust:1.100-slim-bookworm`) dan checklist 2 langkah migrasi ke Supabase Session Pooler (`5432`).
- **Non-Goals:**
  - Tidak mengubah `Dockerfile`, `docker-compose.yml`, `resources/js/components/map/`, maupun halaman UI `resources/js/pages/`.
  - Tidak menjalankan migrasi ke Supabase live saat ini (kredensial belum tersedia dari Fawwaz).
  - Tidak menambah migrasi tabel/kolom DB baru.
- **Anti-Goals:**
  - Jangan mematahkan kontrak JSON yang sudah dipakai 6 halaman UI Fawwaz (`het_price: 0`, `props.flash`, `WeatherCacheItem`, `DashboardProps`).
  - Jangan melonggarkan `TrustHosts` menjadi `"*"` — tetap batasi pada host `APP_URL` + subdomain + loopback lokal (`127.0.0.1`, `localhost`) agar proteksi *Host header* tetap aktif di produksi.

## 3. Pendekatan yang Dipertimbangkan (*Approaches*)
1. **Pendekatan A — Paket Lengkap Integrasi & Hardening Produksi *(Dipilih)*:** Sinkronisasi `*_sample.json`, redirect Demo Admin → `/dashboard`, hardening `trust_proxies`/`trust_hosts` + `.env.example`, metadata `source` cuaca non-breaking, 4 minor backend + verifikasi full-stack, dan catatan deploy untuk Dewangga. *Dipilih karena* menuntaskan seluruh risiko integrasi & deploy H-3 tanpa migrasi DB baru.
2. **Pendekatan B — Minimalis (Deploy Blocker + Seeder saja):** Melewati 4 minor backend, flag sumber cuaca, dan verifikasi full-stack. *Ditolak karena* menyisakan celah kecil dan belum membuktikan UI Fawwaz + backend Rust berjalan bersama.
3. **Pendekatan C — Tambah Migrasi Skema DB (`is_fallback`, `het_price` nullable):** *Ditolak karena* UI & data Fawwaz sudah memakai `het_price: 0`, dan perubahan skema di H-3 berisiko mengganggu FE.

## 4. Keputusan Teknis Utama
- **Demo Login Redirect (`src/http/handlers/demo_sessions.rs`):** `admin` → `Redirect::to("/dashboard")`, `petani` → `Redirect::to("/map")`. Perbarui `docs/API_CONTRACT.md` serta ekspektasi test di `tests/auth.rs` & `tests/demo_seed.rs`.
- **Proxy & Host Hardening (`src/app.rs` & `.env.example`):**
  - Tambahkan `middleware.trust_proxies(["*"])`.
  - Bangun daftar `trust_hosts` secara dinamis dari host `APP_URL` (`app_host`, `*.app_host`) ditambah `"127.0.0.1"` dan `"localhost"` agar `curl http://127.0.0.1:8000/up` dari Docker healthcheck mengembalikan `200 OK` meski `APP_ENV=production` dan `APP_URL=https://...`.
  - Ganti `PORT=8000` di `.env.example` menjadi `SERVER_HOST=0.0.0.0` dan `SERVER_PORT=8000` (sesuai `laravel-rust` 0.5.0).
- **Sinkronisasi Seeder (`src/actions/demo_seed.rs`):**
  - Urutan pencarian file di `data_dir`: `fields_sample.json` → `fields.json` → built-in; `market_prices_sample.json` → `market_prices.json` → built-in; `scouting_reports_sample.json` → built-in.
  - Mapping kepemilikan sampel Fawwaz: `user_id == 1` → akun demo `petani` (`petani@taniscope.id`, 6 petak), `user_id` lainnya (`3`, `4`, `5`, dll.) → `poktan2@taniscope.id` (9 petak); jika `owner_email` ada, tetap hormati `owner_email`.
  - Mapping `scouting_reports_sample.json`: petakan `field_id` sampel ke ID `Field` DB yang baru dibuat/ditemukan, simpan laporan secara idempoten (cek `(field_id, issue_type, lat, lng)`), dan jalankan `recalculate_field_status` setelah weather cache & scouting selesai di-seed.
- **Penanda Sumber Cuaca (`src/services/open_meteo.rs`):**
  - Saat menyimpan payload hasil fetch Open-Meteo, sisipkan `"source": "open-meteo"` di root `payload_json`; pada `fallback_weather_payload`, sisipkan `"source": "fallback"`.
- **4 Minor Backend & Test Upgrade:**
  - `src/http/handlers/fields.rs`: tolak `422` jika `estimated_harvest_date < planting_date` pada `store()` dan `update()` (dibandingkan terhadap nilai efektif `next_planting_date` / `next_harvest_date`).
  - `src/http/middleware/mod.rs`: ubah `cache_static_assets` dari prefix `/build/` menjadi `/build/assets/`.
  - `src/http/handlers/market_prices.rs` & `src/http/handlers/scouting_statuses.rs`: pindahkan cek `MarketPricePolicy::manage` dan `ScoutingReportPolicy::update_status` ke `#[validate(authorize(...))]` pada struct input agar non-admin selalu mendapat `403` sebelum validasi input `422`.
  - Hapus `src/http/handlers/welcome.rs` dan ekspornya di `src/http/handlers/mod.rs`.
  - Upgrade assertion komponen Inertia di `tests/` ke `.component("Home")`, `.component("Login")`, `.component("Register")`, `.component("Map")`, `.component("Dashboard")`, `.component("Prices")` (sekarang file `.tsx` sudah tersedia) + tambah test untuk `TrustHosts` produksi (`/up`), validasi tanggal panen, otorisasi `403` sebelum `422`, `cache_static_assets` pada `/build/manifest.json` vs `/build/assets/`, `source` cuaca, dan seeding `*_sample.json`.

## 5. Yang Diserahkan ke Implementer
- Detail implementasi helper parsing host `APP_URL` untuk `trust_hosts` (termasuk strip skema/port dan kasus fallback saat `APP_URL` tidak valid).
- Detail pembuatan payload weather cache peringatan pada beberapa petak sampel saat seeding agar campuran status `sehat`/`waspada`/`kritis` tetap realistis.
- Menjalankan verifikasi akhir: `cargo clippy --all-targets -- -D warnings`, `cargo test`, `npm ci && npm run types:check && npm run check && npm run build`, serta smoke check server nyata dengan UI Fawwaz.
