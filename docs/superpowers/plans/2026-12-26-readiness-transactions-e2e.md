# Database Readiness Check, Transaksi Status Lahan, & Verifikasi E2E Full-Stack Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menambahkan pemeriksaan kesiapan database & migrasi (`GET /ready` + `taniscope db:ready`), menjadikan seluruh 4 jalur pengubah status lahan atomik dalam transaksi PostgreSQL (`laravel::db::transaction`), dan memverifikasi alur demo penuh melalui tes Rust E2E serta browser Chromium nyata.

**Architecture:** Layanan readiness (`src/services/readiness.rs`) mengecek konektivitas PostgreSQL (`SELECT 1` dengan timeout singkat), eksistensi tabel `migrations` + 9 migrasi wajib, serta 6 tabel inti melalui `laravel::db::default_connection()`, lalu dipakai ulang oleh handler publik `GET /ready` dan perintah CLI `db:ready`. Keempat jalur pengubah status lahan (`field_scouting::store`, `scouting_statuses::update`, `fields::update` saat centroid berpindah, dan `open_meteo::get_or_refresh_weather_with_outcome`) dibungkus `laravel::db::transaction` sambil menjaga pemanggilan HTTP Open-Meteo di luar transaksi dan `inertia::flash` setelah commit. Verifikasi penuh dijalankan melalui `tests/e2e_demo_flow.rs` dan sesi Chromium nyata terhadap binary Rust + frontend `public/build/` terbaru + PostgreSQL lokal.

**Tech Stack:** Laravel Rust `0.5.0` (Tokio + Axum), PostgreSQL 16 / Supabase Session Pooler (`5432`), React + Inertia.js + Vite (`public/build/`), `serde`/`serde_json`, `tracing`, `tokio::time::timeout`.

**Spec:** [2026-12-26-readiness-transactions-e2e-design.md](file:///home/antigravity/abilliansyah/TaniScope/docs/superpowers/specs/2026-12-26-readiness-transactions-e2e-design.md)

## Global Constraints

- Kepemilikan folder `AGENTS.md`: **JANGAN** mengubah `Dockerfile`, `docker-compose.yml`, `resources/js/`, maupun `resources/css/`.
- **JANGAN** mengubah perilaku `/up` bawaan Laravel Rust (`.health("/up")` tetap *liveness check*); `/ready` adalah route publik terpisah di `src/routes/web.rs`.
- **JANGAN** menambah migrasi DB baru, dependency `Cargo.toml`/`package.json` baru, atau meng-commit `.env`/`.env.testing`.
- `GET /ready` tidak boleh membocorkan `DATABASE_URL`, username/password DB, nama host internal, atau pesan error SQL mentah ke response publik; detail error hanya dicatat via `tracing::warn!`.
- Panggilan HTTP eksternal Open-Meteo (`client::get`) **WAJIB** dieksekusi di luar `laravel::db::transaction` agar koneksi DB tidak ditahan selama network I/O; `inertia::flash(...)` dijalankan setelah transaksi commit.
- Semua penamaan key JSON/props wajib bahasa Inggris `snake_case`.
- Jangan push langsung ke `main`; kerja tetap di branch `feat/backend-abil`.

## Review Focus

1. **Database benar-benar kosong (tabel `migrations` belum ada sama sekali, seperti proyek Supabase baru sebelum `migrate`):** `GET /ready` harus mengembalikan `503` (bukan `500` karena query `SELECT migration FROM migrations` gagal) dengan `database: "ok"`, `pending_migrations: 9`, dan seluruh 6 `missing_tables`; `taniscope db:ready` keluar dengan exit code `1`. *(Dipin di Task 1 Step 1)*
2. **Database tidak dapat dijangkau dengan kredensial sensitif di `DATABASE_URL`:** `GET /ready` harus mengembalikan `503` dengan `database: "unreachable"`, `ready: false`, dan body JSON bebas dari substring password/DSN; tidak boleh hang tanpa timeout. *(Dipin di Task 1 Step 1)*
3. **Kegagalan `recalculate_field_status` di tengah jalan pada keempat jalur mutasi status lahan:** Transaksi PostgreSQL harus rollback penuh sehingga tidak meninggalkan laporan scouting yatim (`field_scouting::store`), perubahan status laporan tanpa rekalkulasi (`scouting_statuses::update`), perubahan centroid/hapus cache cuaca setengah jalan (`fields::update`), atau upsert `weather_cache` tanpa update status lahan (`open_meteo`). *(Dipin di Task 2 Step 1)*
4. **Open-Meteo HTTP call tetap di luar transaksi DB & fallback tetap berjalan saat upstream gagal:** Saat Open-Meteo mengembalikan 500/timeout, tidak ada transaksi terbuka selama HTTP I/O dan fallback stale/synthetic tetap menyimpan/mengembalikan cache tanpa error. *(Dipin di Task 2 Step 1)*
5. **Petani baru mulai dengan tepat 0 lahan (tidak bocor lahan sampel/petani lain) dan seluruh mutasi langsung tampil di UI serta bertahan setelah refresh (F5):** Dibuktikan di `tests/e2e_demo_flow.rs` sekaligus pada uji browser Chromium nyata. *(Dipin di Task 3 Step 1 & Step 6)*

---

### Task 1: Database & Migration Readiness Check (`GET /ready` + CLI `taniscope db:ready`)

**Files:**
- Create: `src/services/readiness.rs`
- Modify: `src/services/mod.rs`
- Create: `src/http/handlers/readiness.rs`
- Modify: `src/http/handlers/mod.rs`
- Modify: `src/routes/web.rs`
- Create: `src/console/db_ready.rs`
- Modify: `src/console/mod.rs`
- Create: `tests/readiness.rs`

**Interfaces:**
- Consumes: `laravel::db::default_connection()`, `Connection::query`, `Connection::schema().has_table(...)`, `tokio::time::timeout`.
- Produces:
  - `pub const REQUIRED_MIGRATIONS: &[&str]` (9 nama stem file di `database/migrations/` tanpa `.rs`)
  - `pub const REQUIRED_TABLES: &[&str] = &["users", "sessions", "fields", "scouting_reports", "market_prices", "weather_cache"]`
  - `#[derive(Debug, Clone, Serialize, PartialEq, Eq)] pub struct ReadinessReport { pub status: &'static str, pub ready: bool, pub database: &'static str, pub pending_migrations: usize, pub missing_tables: Vec<&'static str> }`
  - `pub async fn check_database_readiness() -> ReadinessReport` di `src/services/readiness.rs`
  - Route publik `GET /ready` → `http::handlers::readiness::show` (HTTP `200` saat `report.ready`, `503` saat `!report.ready`, JSON `ReadinessReport`)
  - CLI command `#[command("db:ready")]` di `src/console/db_ready.rs` (exit `0` saat siap, `1` saat belum siap)

- [ ] **Step 1: Write failing tests in `tests/readiness.rs`**

Buat `tests/readiness.rs` yang mencakup 5 skenario berikut:
1. `required_migrations_matches_database_migrations_directory`: membaca semua file `.rs` di `database/migrations/` (urut leksikografis, strip `.rs`), assert sama persis dengan `app::services::readiness::REQUIRED_MIGRATIONS` (panjang 9).
2. `ready_endpoint_and_cli_succeed_when_database_is_migrated`:
   - `app.get("/ready").await` → `assert_status(200)`, JSON `{ "status": "ok", "ready": true, "database": "ok", "pending_migrations": 0, "missing_tables": [] }`.
   - `app.command("db:ready").await.assert_successful()`.
3. `ready_returns_503_and_cli_fails_when_migration_row_or_table_is_missing`:
   - Hapus 1 baris di `migrations` (`DELETE FROM migrations WHERE migration = '2026_12_25_000005_create_weather_cache_table'`) dan drop tabel `weather_cache` (`DROP TABLE weather_cache`).
   - `app.get("/ready").await` → `assert_status(503)`, JSON `status == "not_ready"`, `ready == false`, `database == "ok"`, `pending_migrations == 1`, `missing_tables == ["weather_cache"]`.
   - `app.command("db:ready").await.assert_exit_code(1)`.
4. `ready_returns_503_without_500_when_migrations_table_is_absent` *(Review Focus #1)*:
   - Jalankan `DROP TABLE migrations` serta drop seluruh 6 tabel inti (`DROP TABLE weather_cache, scouting_reports, fields, market_prices, sessions, users CASCADE`).
   - `app.get("/ready").await` → `assert_status(503)`, JSON `ready == false`, `database == "ok"`, `pending_migrations == 9`, `missing_tables` berisi seluruh 6 tabel inti.
   - `app.command("db:ready").await.assert_exit_code(1)`.
5. `ready_returns_503_without_leaking_credentials_when_database_is_unreachable` *(Review Focus #2)*:
   - Bangun test app tanpa `refresh_database` via `app::configure().for_testing(env!("CARGO_MANIFEST_DIR")).with_envs([("DATABASE_URL", "postgres://taniscope_user:secret_demo_pw_999@127.0.0.1:1/taniscope_down")]).create()` (pola sama seperti `tests/production_readiness.rs`).
   - `app.get("/ready").await` → `assert_status(503)`, JSON `status == "not_ready"`, `ready == false`, `database == "unreachable"`, `pending_migrations == 9`, dan body string **tidak** mengandung `"secret_demo_pw_999"`, `"taniscope_user"`, `"127.0.0.1:1"`, maupun `"postgres://"`.

- [ ] **Step 2: Run readiness tests to verify they fail**

Run: `cargo test --test readiness`
Expected: FAIL to compile karena `app::services::readiness` dan route `/ready` belum ada.

- [ ] **Step 3: Implement `src/services/readiness.rs` and export in `src/services/mod.rs`**

- Tambahkan `pub mod readiness;` di `src/services/mod.rs`.
- Di `src/services/readiness.rs`, definisikan:
  - `pub const REQUIRED_MIGRATIONS: &[&str]` dengan 9 stem persis sesuai `database/migrations/`:
    - `"0001_01_01_000000_create_users_table"`
    - `"0001_01_01_000001_create_sessions_table"`
    - `"0001_01_01_000002_create_cache_table"`
    - `"0001_01_01_000003_create_jobs_table"`
    - `"2026_12_25_000001_add_role_and_region_to_users_table"`
    - `"2026_12_25_000002_create_fields_table"`
    - `"2026_12_25_000003_create_scouting_reports_table"`
    - `"2026_12_25_000004_create_market_prices_table"`
    - `"2026_12_25_000005_create_weather_cache_table"`
  - `pub const REQUIRED_TABLES: &[&str] = &["users", "sessions", "fields", "scouting_reports", "market_prices", "weather_cache"]`.
  - `ReadinessReport` (`status`: `"ok"` atau `"not_ready"`, `ready`: `bool`, `database`: `"ok"` atau `"unreachable"`, `pending_migrations`: `usize`, `missing_tables`: `Vec<&'static str>`).
  - `pub async fn check_database_readiness() -> ReadinessReport`:
    - Bungkus seluruh pemeriksaan dalam `tokio::time::timeout(Duration::from_secs(3), check_database_readiness_inner())`.
    - Jika `Err(_elapsed)` atau `default_connection()` gagal atau `SELECT 1` gagal, catat `tracing::warn!` internal (tanpa mencetak `DATABASE_URL`) dan kembalikan `ReadinessReport::unreachable()` (`status: "not_ready"`, `ready: false`, `database: "unreachable"`, `pending_migrations: REQUIRED_MIGRATIONS.len()`, `missing_tables: REQUIRED_TABLES.to_vec()`).
    - Jika `SELECT 1` berhasil:
      - Cek `connection.schema().has_table("migrations").await`. Jika `true`, jalankan `SELECT migration FROM migrations` dan hitung berapa elemen `REQUIRED_MIGRATIONS` yang belum tercatat; jika `false`, `pending_migrations = REQUIRED_MIGRATIONS.len()`.
      - Untuk setiap `table` di `REQUIRED_TABLES`, cek `connection.schema().has_table(table).await`; kumpulkan yang `false` ke `missing_tables`.
      - Jika query metadata gagal di tengah jalan (mis. koneksi putus), perlakukan sebagai `ReadinessReport::unreachable()` + `tracing::warn!`.
      - `ready = pending_migrations == 0 && missing_tables.is_empty()`, `status = if ready { "ok" } else { "not_ready" }`, `database = "ok"`.

- [ ] **Step 4: Implement `GET /ready` handler and register route**

- Buat `src/http/handlers/readiness.rs` dengan `pub async fn show() -> Response`:
  - Panggil `check_database_readiness().await`.
  - Pilih status `StatusCode::OK` jika `report.ready` atau `StatusCode::SERVICE_UNAVAILABLE` jika tidak.
  - Kembalikan `(status, Json(report)).into_response()` dengan header `Cache-Control: no-store`.
- Export `pub mod readiness;` di `src/http/handlers/mod.rs`.
- Daftarkan `route.get("/ready", readiness::show);` di `src/routes/web.rs` di luar grup `Authenticate` (publik).

- [ ] **Step 5: Implement CLI command `taniscope db:ready`**

- Buat `src/console/db_ready.rs` dengan `#[command("db:ready")] pub async fn db_ready(console: &mut Console) -> laravel::Result<u8>`:
  - Panggil `check_database_readiness().await`.
  - Jika `report.ready`: cetak ringkasan via `console.info(...)` (status `ok`, 0 pending migrations, 6 tabel inti tersedia) dan kembalikan `Ok(0)`.
  - Jika belum siap: cetak status `database`, jumlah `pending_migrations`, dan daftar `missing_tables` via `console.error(...)` (plus saran jalankan `migrate --force` jika `database == "ok"`) dan kembalikan `Ok(1)`.
- Daftarkan `mod db_ready;` di `src/console/mod.rs`.

- [ ] **Step 6: Run tests and clippy for Task 1**

Run: `cargo test --test readiness && cargo clippy --all-targets -- -D warnings`
Expected: Semua 5 tes di `tests/readiness.rs` PASS dan clippy 0 warnings.

- [ ] **Step 7: Commit Task 1**

```bash
git add src/services/readiness.rs src/services/mod.rs src/http/handlers/readiness.rs src/http/handlers/mod.rs src/routes/web.rs src/console/db_ready.rs src/console/mod.rs tests/readiness.rs
git commit -m "feat(backend): add database and migration readiness endpoint and CLI"
```

---

### Task 2: Atomic Transactions Across All 4 Field-Status-Changing Paths

**Files:**
- Modify: `src/http/handlers/field_scouting.rs`
- Modify: `src/http/handlers/scouting_statuses.rs`
- Modify: `src/http/handlers/fields.rs`
- Modify: `src/services/open_meteo.rs`
- Modify: `tests/scouting.rs`
- Modify: `tests/fields.rs`
- Modify: `tests/weather.rs`

**Interfaces:**
- Consumes: `laravel::db::transaction`, `crate::actions::scouting::recalculate_field_status(field_id: u64) -> laravel::Result<String>`.
- Produces: Perilaku atomik pada 4 titik entry eksisting tanpa mengubah signature HTTP route, props Inertia, atau return type publik:
  1. `field_scouting::store`: `create!(ScoutingReport)` + `recalculate_field_status(field.id)` dalam 1 transaksi; `inertia::flash` setelah commit.
  2. `scouting_statuses::update`: `update!(report { status })` + `recalculate_field_status(field_id)` dalam 1 transaksi; `inertia::flash` setelah commit.
  3. `fields::update`: `update!(field { ... })` + (bila `centroid_moved`: hapus `WeatherCache` + `recalculate_field_status` jika `form.status.is_missing()`) dalam 1 transaksi; `inertia::flash` setelah commit.
  4. `open_meteo::get_or_refresh_weather_with_outcome`: HTTP `client::get(...)` tetap **sebelum** transaksi; hanya blok `if let Some(mut payload) = parsed_payload` yang membungkus `upsert_weather_cache(...)` + `recalculate_field_status(field.id)` dalam `laravel::db::transaction`.

- [ ] **Step 1: Write failing atomic-rollback tests across all 4 paths** *(Review Focus #3 & #4)*

Gunakan trigger PostgreSQL sementara di dalam masing-masing tes (`CREATE FUNCTION fail_on_field_status_change() RETURNS trigger ... RAISE EXCEPTION 'simulated field status failure'; CREATE TRIGGER trg_fail_field_status BEFORE UPDATE ON fields FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION fail_on_field_status_change();`) yang hanya memicu error saat `recalculate_field_status` mengubah `fields.status`:
1. Di `tests/scouting.rs`:
   - `creating_scouting_report_rolls_back_when_status_recalculation_fails`: pasang trigger, kirim `POST /fields/{field}/scouting` (`severity: "tinggi"`), assert status `500`, lalu assert `ScoutingReport::query().filter(ScoutingReport::field_id.eq(field.id)).count().await? == 0` dan `Field::find_or_fail(field.id).await?.status == "sehat"`.
   - `updating_scouting_status_rolls_back_when_status_recalculation_fails`: buat laporan `"tinggi"` (lahan jadi `"kritis"`), pasang trigger, kirim `PATCH /scouting/{report}/status` `{ "status": "selesai" }`, assert status `500`, lalu assert `ScoutingReport::find_or_fail(report.id).await?.status == "open"` dan `Field::find_or_fail(field.id).await?.status == "kritis"`.
2. Di `tests/fields.rs`:
   - `moving_field_centroid_rolls_back_field_and_weather_cache_when_recalculation_fails`: buat lahan dengan `WeatherCache` `has_warning: true` dan `field.status == "waspada"`, pasang trigger, kirim `PUT /fields/{field}` memindahkan `centroid_lat`/`centroid_lng` (tanpa field `status`), assert status `500`, lalu assert `centroid_lat` tetap nilai lama, `field.status == "waspada"`, dan `WeatherCache` untuk `field.id` masih ada (`exists() == true`).
3. Di `tests/weather.rs`:
   - `live_weather_refresh_rolls_back_cache_when_status_recalculation_fails`: fake Open-Meteo dengan payload hujan lebat (`precipitation_sum` > 50 → `has_warning: true` sehingga `recalculate_field_status` mengubah `"sehat"` → `"waspada"`), pasang trigger, panggil `get_or_refresh_weather(&field).await`, assert `Err(_)`, lalu assert tidak ada `WeatherCache` tersimpan untuk `field.id` dan `Field::find_or_fail(field.id).await?.status == "sehat"`.
   - `open_meteo_http_fetch_runs_outside_database_transaction`: fake Open-Meteo dengan respon sukses normal (atau 500 fallback), pastikan `laravel::db::in_transaction()? == false` sebelum dan sesudah pemanggilan, serta fallback tetap mengembalikan cache saat upstream 500.

- [ ] **Step 2: Run new rollback tests to verify they fail (RED)**

Run: `cargo test --test scouting rolls_back && cargo test --test fields rolls_back && cargo test --test weather rolls_back`
Expected: Semua 4 tes rollback FAIL karena sebelum dibungkus `laravel::db::transaction`, mutasi pertama sudah ter-commit walau `recalculate_field_status` gagal.

- [ ] **Step 3: Wrap all 4 mutation paths in `laravel::db::transaction`**

1. `src/http/handlers/field_scouting.rs`: bungkus `create!(ScoutingReport { ... }).await?` + `recalculate_field_status(field.id).await?` di dalam `laravel::db::transaction(async |_| { ... Ok(()) }).await?;`. Biarkan `inertia::flash(...)` tetap setelah blok transaksi.
2. `src/http/handlers/scouting_statuses.rs`: bungkus `update!(report { status: form.status }).await?` + `recalculate_field_status(field_id).await?` di dalam `laravel::db::transaction(async |_| { ... Ok(()) }).await?;`. Biarkan `inertia::flash(...)` tetap setelah blok transaksi.
3. `src/http/handlers/fields.rs`: hitung `should_recalculate = centroid_moved && form.status.is_missing();`, lalu bungkus `update!(field { ... }).await?` + blok `if centroid_moved { WeatherCache::query()...delete().await?; if should_recalculate { recalculate_field_status(field_id).await?; } }` dalam `laravel::db::transaction(async |_| { ... Ok(()) }).await?;`. Biarkan `inertia::flash(...)` tetap setelah blok transaksi.
4. `src/services/open_meteo.rs`: biarkan `client::get(...)` di luar transaksi; di dalam `if let Some(mut payload) = parsed_payload`, bungkus `let saved = upsert_weather_cache(...).await?; recalculate_field_status(field.id).await?; Ok(saved)` dalam `laravel::db::transaction(async |_| { ... }).await?`.

- [ ] **Step 4: Run tests and clippy for Task 2**

Run: `cargo test --test scouting --test fields --test weather && cargo clippy --all-targets -- -D warnings`
Expected: Seluruh tes di `scouting`, `fields`, dan `weather` (lama + 5 tes baru) PASS dan clippy 0 warnings.

- [ ] **Step 5: Commit Task 2**

```bash
git add src/http/handlers/field_scouting.rs src/http/handlers/scouting_statuses.rs src/http/handlers/fields.rs src/services/open_meteo.rs tests/scouting.rs tests/fields.rs tests/weather.rs
git commit -m "fix(backend): wrap all field status recalculation paths in DB transactions"
```

---

### Task 3: Full-Stack E2E Demo Test, Docs Update, & Live Chromium Browser Verification

**Files:**
- Create: `tests/e2e_demo_flow.rs`
- Modify: `docs/API_CONTRACT.md`
- Modify: `docs/DEPLOYMENT.md`

**Interfaces:**
- Consumes: Semua route publik & auth di `src/routes/web.rs`, `GET /ready` (Task 1), transaksi status lahan (Task 2), `seed_demo_users()` + `seed_sample_dataset()` (eksisting), dan build frontend `public/build/`.
- Produces:
  - Tes integrasi end-to-end `tests/e2e_demo_flow.rs` yang membuktikan skenario demo Fawwaz penuh.
  - Dokumentasi `GET /ready` & `taniscope db:ready` di `docs/API_CONTRACT.md` dan `docs/DEPLOYMENT.md` (termasuk perbaikan teks `"2 langkah"` → `"3 langkah"` di `docs/DEPLOYMENT.md` baris 132).
  - Bukti verifikasi langsung pada browser Chromium nyata (sebelum & sesudah refresh F5).

- [ ] **Step 1: Write `tests/e2e_demo_flow.rs` covering Fawwaz's complete demo scenario** *(Review Focus #5)*

Buat `tests/e2e_demo_flow.rs` dengan tes `full_demo_flow_new_petani_field_scouting_and_admin_followup_persists`:
1. Seed akun demo & dataset sampel (15 lahan + 12 harga pasar) via `seed_demo_users()` + `seed_sample_dataset(&users.admin)` sehingga DB dalam kondisi realistis (sudah berisi lahan sampel petani demo).
2. Daftar petani baru via `POST /register` (`name: "Petani Uji Demo"`, `email: "petani.baru@taniscope.id"`, `password: "Password123!"`, `password_confirmation: "Password123!"`, `region: "Indramayu"`), assert redirect `/map`.
3. Ambil user petani baru dari DB, cek `GET /map` & `GET /dashboard` sebagai petani baru (`with_header("X-Inertia", "true")`):
   - Assert component `"Map"`, `props.fields` panjang `0` (tidak bocor 15 lahan sampel), `props.scouting_reports` panjang `0`.
   - Assert component `"Dashboard"`, `props.fields` panjang `0`, `props.kpi.total_fields == 0`.
4. Sebagai petani baru, tambah 1 petak sawah via `POST /fields` (`name: "Petak Uji Coba Indramayu"`, `region: "Indramayu"`, `commodity: "Padi"`, `area_ha: 2.5`, poligon GeoJSON valid, centroid `-6.3271, 108.3219`), assert redirect `/map`.
5. Cek `GET /map` sebagai petani baru: assert `props.fields` panjang `1` dengan `name == "Petak Uji Coba Indramayu"` dan `status == "sehat"`.
6. Sebagai petani baru, kirim laporan scouting via `POST /fields/{new_field.id}/scouting` (`issue_type: "hama"`, `severity: "tinggi"`, `notes: "Wereng coklat di petak uji"`), assert redirect `/map`.
7. Cek `GET /map` & `GET /dashboard` sebagai petani baru: assert status lahan otomatis menjadi `"kritis"` dan laporan scouting `"open"` dengan rekomendasi non-kosong muncul.
8. Login sebagai admin (`POST /login/demo` `{ "role": "admin" }`, assert redirect `/dashboard`).
9. Sebagai admin, tindak lanjuti laporan scouting:
   - `PATCH /scouting/{report.id}/status` `{ "status": "ditindaklanjuti" }` → cek `GET /dashboard` & `GET /map`: status laporan `"ditindaklanjuti"`, status lahan masih `"kritis"`.
   - `PATCH /scouting/{report.id}/status` `{ "status": "selesai" }` → cek `GET /dashboard` & `GET /map`: status laporan `"selesai"`, status lahan kembali `"sehat"`.
10. Sebagai admin, edit salah satu entri `MarketPrice` via `PUT /prices/{price.id}` (ubah `market_price` & `het_price` ke nilai baru, mis. `16500` & `15000`, `stock_status: "defisit"`), assert redirect `/prices`.
11. Verifikasi persistensi lintas halaman (request baru setelah mutasi):
    - `GET /prices` (admin): nilai harga baru muncul.
    - `GET /` (guest/publik): petak `"Petak Uji Coba Indramayu"` dengan status `"sehat"` dan harga pasar yang baru diedit tampil pada props `Home`.
    - `GET /map` (petani baru): status lahan `"sehat"` & laporan `"selesai"` tetap konsisten.

- [ ] **Step 2: Run E2E Rust test**

Run: `cargo test --test e2e_demo_flow`
Expected: PASS.

- [ ] **Step 3: Update `docs/API_CONTRACT.md` and `docs/DEPLOYMENT.md`**

1. `docs/API_CONTRACT.md`:
   - Tambahkan baris `GET /ready` (Publik, JSON `ReadinessReport`, HTTP `200`/`503` untuk cek koneksi PostgreSQL + kelengkapan migrasi & tabel inti) pada tabel Daftar Route Lengkap.
   - Tambahkan contoh payload JSON `200` dan `503` untuk `GET /ready` pada bagian kontrak endpoint.
2. `docs/DEPLOYMENT.md`:
   - Perbarui baris 132 (`"2 langkah"` → `"4 langkah"` atau sesuai daftar aktual) dan tambahkan langkah verifikasi `docker exec taniscope /app/taniscope db:ready` serta `curl -i http://127.0.0.1:8000/ready` tepat setelah `migrate --force`.
   - Tambahkan catatan eksplisit untuk Dewangga bahwa `/up` tetap *liveness probe* sedangkan `/ready` adalah *readiness probe* (opsional bisa dipakai di `docker-compose.yml` healthcheck bila ingin Docker menandai `unhealthy` saat migrasi/Supabase belum siap).
   - Tambahkan item checklist di bagian 7 (`Pre-Demo`): cek `GET /ready` → `200` (`pending_migrations: 0`) dan `taniscope db:ready` → exit `0`.

- [ ] **Step 4: Run full static, build, and automated test verification**

Run:
```bash
npm run types:check && npm run build && cargo clippy --all-targets -- -D warnings && cargo test
```
Expected:
- `npm run types:check` PASS (0 errors).
- `npm run build` PASS (aset `public/build/` memuat UI Fawwaz `544e03b` & `<TaniMap />` Dewa `325072b`).
- `cargo clippy --all-targets -- -D warnings` PASS (0 warnings).
- `cargo test` PASS seluruh suite (54 tes lama + tes baru `readiness`, rollback transaksi, dan `e2e_demo_flow`).

- [ ] **Step 5: Commit Task 3 code, tests, and docs**

```bash
git add tests/e2e_demo_flow.rs docs/API_CONTRACT.md docs/DEPLOYMENT.md
git commit -m "test(backend): add full-stack E2E demo flow test and readiness docs"
```

- [ ] **Step 6: Live Chromium Browser Verification against Full-Stack Local Server** *(Review Focus #5)*

1. Pastikan layanan PostgreSQL lokal berjalan (`sudo service postgresql status || sudo service postgresql start`), lalu siapkan DB dev lokal (`taniscope_dev` di `.env`) dengan:
   ```bash
   ./target/debug/taniscope migrate --force && ./target/debug/taniscope db:ready && ./target/debug/taniscope demo:reset --force
   ```
2. Jalankan server full-stack lokal sebagai daemon (`run_command` dengan `IsDaemon: true`):
   ```bash
   SERVER_HOST=127.0.0.1 SERVER_PORT=18080 ./target/debug/taniscope
   ```
3. Delegasikan ke subagent `browser` (`Model: "flash"`) untuk mengeksekusi alur penuh pada `http://127.0.0.1:18080`:
   - Cek `http://127.0.0.1:18080/ready` menampilkan JSON `ready: true`, `pending_migrations: 0`.
   - Buka `/register`, daftarkan akun petani baru (mis. `Petani Browser Demo`, `petani.browser@taniscope.id`), submit → konfirmasi mendarat di `/map` dengan **0 lahan** (state kosong, bukan 15 lahan sampel).
   - Tambah 1 petak baru lewat UI `/map` (gambar poligon di `<TaniMap />` atau isi form tambah petak) → konfirmasi petak langsung tampil di UI tanpa refresh → **reload halaman (F5)** → konfirmasi petak tetap ada.
   - Tambah 1 laporan scouting (mis. `hama`, `tinggi`) pada petak tersebut → konfirmasi laporan & perubahan status lahan (`kritis`) langsung tampil di UI tanpa refresh → **reload halaman (F5)** → konfirmasi tetap bertahan.
   - Logout, buka `/login`, klik **Demo Admin / Penyuluh** → konfirmasi mendarat di `/dashboard`, ubah status laporan scouting petani baru tersebut (`ditindaklanjuti` → `selesai`) → konfirmasi perubahan langsung tampil & bertahan setelah **reload (F5)**.
   - Buka `/prices`, edit 1 harga pasar → konfirmasi langsung tampil di tabel & bertahan setelah **reload (F5)**, lalu buka `/` (publik) untuk memastikan petak baru & harga pasar yang diedit tampil di halaman utama.
4. Hentikan daemon server sementara menggunakan `manage_task` (`action: "kill"`) begitu verifikasi browser selesai, dan pastikan `git status` tetap bersih (tidak ada perubahan file di luar scope).
