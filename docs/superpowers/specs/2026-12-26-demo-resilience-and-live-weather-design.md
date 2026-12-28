# Desain: Demo-Day Resilience, Live Weather Refresh, & Public Endpoint Hardening — TaniScope

- **Tanggal:** 26 Desember 2026
- **Pemilik:** Abil (Backend Laravel Rust + DB)
- **Branch kerja:** `feat/backend-abil` (berangkat dari `upstream/dev` `025c05d`)
- **Ukuran pekerjaan:** Perubahan terarah (*small change* di area backend Abil + docs, tanpa migrasi skema DB baru dan tanpa mengubah kontrak FE yang sudah berjalan).

## 1. Tujuan & Alasan (*Intent & Why*)
Backend dan database Supabase sudah siap dan terhubung, namun menjelang hari penjurian (29 Desember 2026) masih ada tiga risiko operasional nyata saat demo live:
1. Setelah sesi latihan, data demo di Supabase menjadi kotor (lahan tes tambahan, status scouting yang sudah diubah ke `selesai`), sementara `POST /demo/seed` hanya bersifat *additive*.
2. Data cuaca hasil `db:seed` memakai data simulasi dengan TTL 6 jam, sehingga klik lahan selama 6 jam pertama tidak memanggil Open-Meteo asli untuk menampilkan prakiraan real-time Indramayu.
3. Endpoint publik (`POST /register`, `POST /login/demo`) dan `POST /demo/seed` belum memakai *rate limit* (`Throttle`) ketika terekspos di internet lewat Cloudflare Tunnel.

## 2. Goals, Non-Goals, & Anti-Goals
- **Goals:**
  1. **Reset demo bersih (HTTP + CLI):**
     - `POST /demo/seed` tetap *backward-compatible* (tanpa body atau `{ "reset": false }` berjalan *additive idempotent* seperti biasa), dan bila menerima `{ "reset": true }` akan menghapus seluruh `fields` (cascade ke `scouting_reports` & `weather_cache`) dan `market_prices` lalu melakukan seed ulang bersih dari `database/data/*_sample.json` (15 petak Indramayu, 5 scouting, 12 harga pasar, 15 weather cache).
     - Tambah perintah CLI **`taniscope demo:reset`** dengan flag `--force` (`console.confirm_to_proceed(force)`) agar operator bisa mereset Supabase dengan aman sebelum penjurian (`docker exec taniscope /app/taniscope demo:reset --force`).
  2. **Cuaca live Open-Meteo (`?refresh=1` + CLI `weather:warm`):**
     - Tambah query opsional `GET /fields/{field}/weather?refresh=1` (juga menerima `refresh=true`) yang melewati pemeriksaan TTL 6 jam untuk mengambil prakiraan terbaru dari Open-Meteo, lalu memperbarui `weather_cache` + rekalkulasi status lahan (tetap *graceful fallback* ke cache terakhir / simulasi bila Open-Meteo gagal atau timeout).
     - Tambah perintah CLI **`taniscope weather:warm`** (dengan flag opsional `--force` untuk melewati TTL 6 jam) untuk memanaskan cache cuaca asli Open-Meteo bagi seluruh lahan secara berurutan (sopan terhadap rate-limit Open-Meteo, mencatat ringkasan jumlah `live` vs `fallback`).
  3. **Proteksi spam URL publik & tutup 2 minor test:**
     - Pasang middleware `Throttle` pada: `POST /register` (`10/menit`), `POST /login/demo` (`20/menit` — longgar untuk banyak juri sekaligus), dan `POST /demo/seed` (`5/menit`).
     - Tutup 2 minor test dari review sebelumnya: pastikan fallback scouting pada `tests/demo_seed.rs` (Case 1) benar-benar membuat baris fallback valid (`scouting_reports_created == 1`), dan tambah uji payload invalid `PUT /prices/{id}` oleh `petani` → `403` di `tests/prices.rs`.
  4. Perbarui `docs/API_CONTRACT.md` & `docs/DEPLOYMENT.md` dengan dokumentasi `{ reset: true }`, `?refresh=1`, `demo:reset --force`, dan `weather:warm --force`.
- **Non-Goals:**
  - Tidak menyentuh folder Fawwaz (`resources/js/`, `resources/css/`) maupun Dewangga (`Dockerfile`, `docker-compose.yml`).
  - Tidak menambah migrasi tabel/kolom DB baru.
  - Tidak menghapus tabel `users` atau `sessions` saat `demo:reset` (akun admin/petani tetap login dan tidak terputus).
- **Anti-Goals:**
  - Jangan memutus sesi admin yang sedang menekan `POST /demo/seed` dengan `{ "reset": true }`.
  - Jangan membuat `weather:warm` gagal seluruhnya hanya karena 1 lahan gagal menghubungi Open-Meteo — tiap lahan harus jatuh aman ke stale cache/fallback dan lanjut ke lahan berikutnya.
  - Jangan memasang limit `Throttle` terlalu ketat pada `/login/demo` sehingga memblokir juri yang bergantian mencoba akun demo.

## 3. Pendekatan yang Dipertimbangkan (*Approaches*)
1. **Pendekatan A — Paket Demo-Day Resilience & Live Open-Meteo *(Dipilih)*:** Reset demo bersih (HTTP `{ reset: true }` + CLI `demo:reset --force`), refresh cuaca live (`?refresh=1` + CLI `weather:warm`), `Throttle` pada endpoint publik/demo, dan penutupan 2 minor test. *Dipilih karena* langsung mengamankan hari penjurian tanpa migrasi DB maupun perubahan FE.
2. **Pendekatan B — Minimalis (Hanya Reset Demo & Rate-Limit):** Melewati `?refresh=1` dan `weather:warm`. *Ditolak karena* cuaca awal hasil seed tetap simulasi selama 6 jam pertama.
3. **Pendekatan C — Tambah Export CSV Server-Side & Endpoint Publik Baru:** *Ditolak karena* UI Fawwaz sudah menangani Export CSV & Cetak PDF client-side sesuai PRD `F-07`.

## 4. Keputusan Teknis Utama
- **Reset Demo (`src/actions/demo_seed.rs`, `src/http/handlers/demo_seeds.rs`, `src/console/demo_reset.rs`):**
  - Tambah `pub async fn reset_and_seed_sample_dataset(admin: &User) -> laravel::Result<SeedSummary>` dan `pub async fn reset_and_seed_sample_dataset_from_dir(admin: &User, data_dir: &Path) -> laravel::Result<SeedSummary>` yang menghapus semua baris `Field` (cascade ke `scouting_reports` & `weather_cache`) dan `MarketPrice` dalam satu urutan bersih (atau transaksi DB jika didukung driver) lalu memanggil `seed_sample_dataset_from_dir`, tanpa menyentuh `users`/`sessions`.
  - Di `demo_seeds::store`, terima payload opsional `{ "reset": bool }` (default `false` agar body kosong `{}` maupun tanpa body tetap berjalan normal).
  - Di `src/console/demo_reset.rs`, buat `#[command("demo:reset")]` dengan `#[arg(long)] force: bool`, panggil `console.confirm_to_proceed(force).await?`, pastikan demo users ada, lalu panggil `reset_and_seed_sample_dataset(&users.admin).await?`.
- **Live Weather Refresh & Warm (`src/services/open_meteo.rs`, `src/http/handlers/field_weather.rs`, `src/console/weather_warm.rs`):**
  - Tambah `pub async fn get_or_refresh_weather_with_options(field: &Field, force_refresh: bool) -> laravel::Result<WeatherCache>` (pertahankan `get_or_refresh_weather(field)` sebagai wrapper `force_refresh = false` agar tidak mematahkan pemanggil lama). Saat `force_refresh == true`, lewati early-return cache TTL dan langsung fetch Open-Meteo (bila gagal, tetap fallback ke `existing` stale cache atau `fallback_weather_payload`).
  - Di `field_weather::show`, baca query opsional `#[laravel::query]` (`refresh: Option<String>` atau bool — menerima `"1"` / `"true"` secara case-insensitive).
  - Di `src/console/weather_warm.rs`, buat `#[command("weather:warm")]` dengan `#[arg(long)] force: bool` yang memproses seluruh `Field` terurut berdasarkan `id`, memanggil `get_or_refresh_weather_with_options(&field, force).await`, dan mencetak ringkasan jumlah `open-meteo` vs `fallback`.
- **Rate Limiting (`src/routes/web.rs`):**
  - Pasang `Throttle::per_minute(10)` pada `POST /register`, `Throttle::per_minute(20)` pada `POST /login/demo`, dan `Throttle::per_minute(5)` pada `POST /demo/seed`.

## 5. Yang Diserahkan ke Implementer
- Detail transaksi/urutan delete pada `reset_and_seed_sample_dataset_from_dir` dan penanganan body kosong / JSON `{}` pada `POST /demo/seed` agar tidak error `400`/`422` saat FE tidak mengirim `reset`.
- Detail registrasi modul `demo_reset` & `weather_warm` di `src/console/mod.rs` agar otomatis ditemukan oleh CLI `taniscope`.
- Penulisan tes TDD untuk seluruh perilaku di atas dan verifikasi penuh `cargo clippy --all-targets -- -D warnings && cargo test`.
