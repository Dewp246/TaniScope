# TaniScope — Rancangan Teknis Backend & Pondasi Ringan

**Tanggal:** 25 Desember 2026  
**Target Deadline:** 29 Desember 2026  
**Branch Kerja:** `feat/backend-abil` (target PR ke `dev`)  
**Cakupan:** Pondasi Backend Laravel Rust (`src/`, `database/migrations/`, `database/seeders/`, `Cargo.toml`) + Perapian Konfigurasi Build Frontend Ringan (`package.json`, `vite.config.ts`, `resources/views/app.html`, `public/manifest.json`)

---

## 1. Tujuan & Latar Belakang (*Intent & Why*)

**TaniScope** adalah aplikasi WebGIS pertanian presisi & transparansi harga pangan (adaptasi OneSoil untuk Indonesia) yang dikembangkan oleh tim 3 orang (**Fawwaz** — UI & data sampel, **Dewangga** — WebGIS `<TaniMap />` & Docker/ZimaOS, **Abil** — Backend Laravel Rust & DB) untuk lomba dengan deadline **29 Desember 2026**.

Scaffold awal Laravel Rust (`laravel-rust 0.5.0`, React 19, Inertia v3, Tailwind v4, Vite Plus, Docker) sudah tersedia di `dev`. Sekarang kita membutuhkan pondasi backend yang lengkap, aman secara RBAC, teruji, serta konfigurasi build/payload yang ringan agar:
1. **Lancar di HP petani kelas bawah** (Android RAM 2–4 GB, jaringan 3G/4G lemah di sawah) — menjadi nilai jual nyata di depan juri.
2. **Membuka jalur kerja paralel** untuk Fawwaz dan Dewangga sesuai kontrak `docs/API_CONTRACT.md` tanpa saling menunggu atau bentrok file.
3. **Siap demo 3–5 menit tanpa gagal** berkat caching Open-Meteo dengan *graceful fallback*, 2 tombol Demo Login 1-klik, dan fitur Muat Data Sampel.

---

## 2. Goals, Non-Goals, & Anti-Goals

### Goals
- Mengimplementasikan seluruh skema 5 tabel PostgreSQL via forward-only Rust migrations + typed models (`#[model]`), policies (`#[policy]`), dan factories (`#[factory]`) sesuai `laravel-rust 0.5.0`.
- Menyediakan seluruh 18 route web/Inertia/JSON pada `docs/API_CONTRACT.md` dengan validasi `Valid<T>`, otorisasi RBAC ketat (`guest`, `petani`, `admin`), dan shared Inertia props (`auth.user`, `flash`).
- Mengintegrasikan Open-Meteo 7-day forecast dengan cache DB 6 jam (`weather_cache`), evaluasi 3 ambang peringatan dini, dan *graceful fallback* tanpa pernah mengembalikan HTTP 500 saat API cuaca gangguan.
- Mengimplementasikan logika domain *Field Scouting* (matriks rekomendasi mitigasi 4×3 + rekalkulasi otomatis `fields.status`), agregasi KPI & curah hujan `/dashboard`, CRUD `/prices`, serta seeder demo idempoten (`POST /demo/seed`).
- Merapikan pondasi performa perangkat petani: mengganti `@turf/turf` utuh dengan `@turf/area` + `@turf/centroid`, mengatur vendor chunk splitting di `vite.config.ts`, mengoptimalkan font (`display=swap`) & PWA `manifest.json`, kompresi HTTP (`gzip`/`brotli`) + cache header aset statis, serta pembulatan koordinat GeoJSON 5 desimal.
- Menjalankan & memverifikasi seluruh suite test backend dengan **PostgreSQL lokal** sekarang, dan siap pindah ke **Supabase Session Pooler (port `5432`)** cukup dengan mengganti `DATABASE_URL` di `.env` saat Fawwaz selesai membuatnya.

### Non-Goals
- **Tidak membangun halaman UI lengkap atau komponen peta** — halaman React penuh (`Home`, `Login`, `Register`, `Map`, `Dashboard`, `Prices`), *Side Drawer*, Recharts, tombol *Share WA*, dan export CSV/`@media print` adalah area **Fawwaz**; komponen `<TaniMap />` (`preferCanvas`, toggle OSM, GPS *Lokasi Saya*) adalah area **Dewangga**.
- **Tidak mengubah `Dockerfile` atau `docker-compose.yml`** (area Dewangga), kecuali memberi catatan bila ada kebutuhan runtime baru.
- **Tidak membangun *Offline-First* Service Worker / IndexedDB sync queue** dan **tidak mengaktifkan Inertia SSR** (lihat bagian Pendekatan).
- **Tidak membangun fitur transaksi / e-commerce** atau role tambahan selain `petani` & `admin`.

### Anti-Goals (Kegagalan Meskipun Secara Teknis Berjalan)
- Mengubah nama field JSON/Inertia props di luar `snake_case` pada `docs/API_CONTRACT.md` atau mengubah signature `<TaniMapProps>`.
- Mengirim seluruh data cuaca semua lahan secara paksa di load awal `/map` sehingga membengkakkan payload di HP petani.
- Mengembalikan error `500` ke user/juri saat Open-Meteo lambat, timeout, atau rate-limit.
- Mengandalkan penyembunyian tombol di frontend tanpa validasi kepemilikan (`fields.user_id == auth.id`) dan role (`admin`) di backend Rust.
- Memasukkan dependency berat (`@turf/turf` utuh, `jsPDF`, `html2canvas`) ke bundle client.

---

## 3. Batasan & Aturan Tim (*Constraints*)

- **Kepemilikan folder (`AGENTS.md` & `docs/COLLABORATION.md`):**
  - Backend & DB (Abil): `src/`, `database/migrations/`, `database/seeders/`, `tests/`, `Cargo.toml`, `Cargo.lock`, `build.rs`.
  - Perapian konfigurasi bersama (disepakati oleh user): `package.json`, `package-lock.json`, `vite.config.ts`, `resources/views/app.html`, `public/manifest.json`.
  - Area Fawwaz (`resources/js/pages/*`, `layouts/`, `components/ui/`, `components/dashboard/`, `resources/css/`) dan Dewangga (`resources/js/components/map/`, `Dockerfile`, `docker-compose.yml`) tidak disentuh untuk fitur UI/peta.
- **Database PostgreSQL & Supabase:**
  - Wajib kompatibel dengan **Supabase Session Pooler (port `5432`)** (bukan Transaction Pooler `6543`).
  - Semua perubahan skema wajib melalui forward-only migrations di `database/migrations/`.
  - `fields.geojson` & `weather_cache.payload_json` disimpan sebagai `JSONB`.
- **Alur Git:**
  - Semua kerja dilakukan di branch `feat/backend-abil` pada fork `abilliansyah/TaniScope`, lalu diajukan PR ke `Dewp246/TaniScope` branch `dev`. Tidak pernah push ke `main`.
- **Framework Idioms (`laravel-rust 0.5.0`):**
  - Wajib mengikuti panduan dokumentasi crate terpasang (via `node .agents/skills/writing-laravel-rust-apps/scripts/docs-path.mjs`) dan built-in skills di `.agents/skills/`.
  - Tidak menggunakan extractor Axum mentah (`Form<T>`, `Json<T>`, `Query<T>`); wajib pakai `Valid<T>` (`#[laravel::input]`) dan `Query<T>` (`#[laravel::query]`).
  - Baca waktu melalui `laravel::now()`, baca env melalui `src/config/`, dan gunakan `#[laravel::test]` + `refresh_database()`.

---

## 4. Pendekatan yang Dipertimbangkan (*Approaches*)

| Pendekatan | Ringkasan | Trade-off | Status |
| :--- | :--- | :--- | :---: |
| **A. Lean Monolith + Lazy-Loaded Split** | Starter `laravel-rust` dengan pemecahan chunk Vite (`leaflet` & `recharts` terpisah), modul Turf ringan (`@turf/area`, `@turf/centroid`), cuaca on-demand (`GET /fields/{id}/weather`), kompresi HTTP + cache aset statis, GeoJSON 5 desimal, dan PWA `manifest.json` ringan tanpa Service Worker. | Bundle awal sangat kecil, cepat dibangun dalam 4 hari oleh 3 orang, aman untuk Docker ZimaOS, minim risiko bug cache saat demo. Kekurangan: butuh koneksi internet minimal (tidak *full offline*). | **Dipilih** |
| **B. Offline-First PWA (A + Service Worker + IndexedDB)** | Menambah `vite-plugin-pwa`, cache tile peta offline, dan antrean sync IndexedDB untuk scouting tanpa sinyal. | Kuat untuk skenario 0% sinyal, tetapi berisiko tinggi menimbulkan bug CSRF/Inertia asset versioning/stale cache saat sprint 4 hari dan memperumit integrasi 3 orang. | Ditolak |
| **C. Inertia SSR + Thin Client** | Mengaktifkan `INERTIA_SSR=true` dan menjalankan server Node.js SSR di dalam container ZimaOS. | Memperumit `Dockerfile` & konsumsi RAM Intel NUC 8 GB, sedangkan peta Leaflet dan grafik Recharts tetap client-only sehingga manfaatnya kecil di `/map` & `/dashboard`. | Ditolak |

---

## 5. Rancangan Teknis Detail

### 5.1 Pondasi Build Frontend & Perangkat Petani (Perapian Bersama)

1. **`package.json` & `package-lock.json`:**
   - Hapus `@turf/turf` (paket utuh).
   - Pasang `@turf/area` dan `@turf/centroid` (hanya fungsi yang dipakai `F-01` untuk luas hektar & titik tengah poligon).
   - Pertahankan package yang sudah disepakati: `leaflet`, `leaflet-draw`, `@types/leaflet`, `@types/leaflet-draw`, `@types/geojson`, `recharts`, `lucide-react`. Tidak memasang library PDF berat.
2. **`vite.config.ts`:**
   - Pertahankan *route-based entry splitting* bawaan `@inertiajs/vite` (`resources/js/pages/*.tsx`).
   - Tambahkan pemisahan chunk vendor (`build.rollupOptions.output.manualChunks` atau opsi ekuivalen di `vite-plus`/Rolldown) agar:
     - `vendor-map`: `leaflet`, `leaflet-draw`, `@turf/area`, `@turf/centroid` (hanya terunduh di halaman yang mengimpor peta: `/` & `/map`).
     - `vendor-charts`: `recharts` (hanya terunduh di `/dashboard`).
     - `vendor-react`: `react`, `react-dom`, `@inertiajs/react`.
3. **`resources/views/app.html` & `public/manifest.json`:**
   - Tambahkan `&display=swap` pada stylesheet Bunny Fonts agar teks langsung tampil memakai font sistem saat sinyal sawah lambat.
   - Tambahkan `<meta name="theme-color" content="#5C6F2B">` dan `<link rel="manifest" href="/manifest.json">`.
   - Buat `public/manifest.json` ringan (`name: "TaniScope"`, `short_name: "TaniScope"`, `display: "standalone"`, `start_url: "/"`, `background_color: "#F5EFE3"`, `theme_color: "#5C6F2B"`, ikon menggunakan aset yang tersedia di `public/`).

---

### 5.2 Skema Database, Migrations, & Typed Models

#### Penyelarasan Kolom `users.password`
Scaffold `laravel-rust 0.5.0` sudah membuat `database/migrations/0001_01_01_000000_create_users_table.rs` dan `src/models/user.rs` dengan `#[derive(Authenticatable)]` yang memakai kolom **`password`** (bertipe `PasswordHash`, di-hash otomatis dengan bcrypt/argon2 dan di-annotate `#[serde(skip)]`).
- **Keputusan desain:** Pertahankan kolom `password` (jangan rename ke `password_hash`) agar session guard native `auth.session::<model::Users<User>>()` berfungsi 100% tanpa kustomisasi berisiko.
- Tambahkan kolom `role` dan `region` ke tabel `users` via migration baru (`alter_users_add_role_and_region.rs`) supaya tidak memodifikasi migration bawaan.
- Catat penyelarasan nama kolom `password` ini sebagai catatan singkat di `docs/ERD.md` saat implementasi agar dokumentasi tetap satu sumber kebenaran.

#### Daftar Forward-Only Migrations (`database/migrations/`)
1. `..._add_role_and_region_to_users_table.rs`
   - `role`: `VARCHAR(20) NOT NULL DEFAULT 'petani'` dengan `CHECK (role IN ('petani', 'admin'))`
   - `region`: `VARCHAR(150) NOT NULL DEFAULT 'Indonesia'`
2. `..._create_fields_table.rs`
   - Kolom sesuai `docs/ERD.md`: `id`, `user_id` (`FK -> users.id ON DELETE CASCADE`), `name`, `region`, `commodity` (`CHECK IN ('Padi','Jagung','Cabai','Bawang Merah')`), `planting_date` (`DATE`), `estimated_harvest_date` (`DATE`), `area_ha` (`DOUBLE PRECISION CHECK (area_ha > 0)`), `estimated_yield_ton` (`DOUBLE PRECISION DEFAULT 0 CHECK (>= 0)`), `farmer_price_per_kg` (`INTEGER DEFAULT 0 CHECK (>= 0)`), `status` (`VARCHAR(20) DEFAULT 'sehat' CHECK IN ('sehat','waspada','kritis')`), `geojson` (`JSONB`), `centroid_lat` (`DOUBLE PRECISION`), `centroid_lng` (`DOUBLE PRECISION`), `created_at`, `updated_at`.
   - Indeks: `idx_fields_user_id`, `idx_fields_status`, `idx_fields_commodity`.
3. `..._create_scouting_reports_table.rs`
   - Kolom sesuai `docs/ERD.md`: `id`, `field_id` (`FK -> fields.id ON DELETE CASCADE`), `user_id` (`FK -> users.id ON DELETE RESTRICT`), `lat`, `lng`, `issue_type` (`CHECK IN ('hama','genangan','kekeringan','penyakit')`), `severity` (`CHECK IN ('rendah','sedang','tinggi')`), `notes` (`TEXT DEFAULT ''`), `recommendation` (`TEXT DEFAULT ''`), `status` (`VARCHAR(25) DEFAULT 'open' CHECK IN ('open','ditindaklanjuti','selesai')`), `created_at`, `updated_at`.
   - Indeks: `idx_scouting_field_status` pada `(field_id, status)`.
4. `..._create_market_prices_table.rs`
   - Kolom sesuai `docs/ERD.md`: `id`, `commodity` (`CHECK`), `region`, `avg_farmer_price` (`INTEGER CHECK >= 0`), `market_price` (`INTEGER CHECK >= 0`), `het_price` (`INTEGER CHECK >= 0`), `stock_status` (`VARCHAR(20) DEFAULT 'aman' CHECK IN ('surplus','aman','defisit')`), `updated_by` (`FK -> users.id ON DELETE SET NULL`, nullable), `recorded_at` (`TIMESTAMPTZ DEFAULT NOW()`), `created_at`, `updated_at`.
   - Indeks: `idx_market_prices_commodity_region` pada `(commodity, region)`.
5. `..._create_weather_cache_table.rs`
   - Kolom sesuai `docs/ERD.md`: `id`, `field_id` (`FK UNIQUE -> fields.id ON DELETE CASCADE`), `payload_json` (`JSONB`), `has_warning` (`BOOLEAN DEFAULT FALSE`), `warning_message` (`TEXT NULL`), `fetched_at` (`TIMESTAMPTZ DEFAULT NOW()`), `created_at`, `updated_at`.

#### Models, Policies, & Factories (`src/models/`)
Mengikuti konvensi Laravel Rust (model + policy + factory dalam satu file, re-export di `src/models/mod.rs`):
- `src/models/user.rs`: `User` (`is_admin(&self) -> bool`, `to_user_info(&self) -> UserInfo` yang hanya mengekspor `id, name, email, role, region`), `UserFactory` dengan state `.petani()` & `.admin()`.
- `src/models/field.rs`: `Field` (relasi `belongs_to User`, `has_many ScoutingReport`, `has_one WeatherCache`), `FieldPolicy` (`view`, `create`, `update`, `delete` → `admin` semua, `petani` hanya `user.id == field.user_id`), `FieldFactory`.
- `src/models/scouting_report.rs`: `ScoutingReport` (relasi `belongs_to Field`, `belongs_to User`), `ScoutingReportPolicy` (`create` pada lahan yang boleh dilihat user; `update_status` hanya `admin`), `ScoutingReportFactory`.
- `src/models/market_price.rs`: `MarketPrice` (relasi `belongs_to User` via `updated_by`), `MarketPricePolicy` (`manage` hanya `admin`), `MarketPriceFactory`.
- `src/models/weather_cache.rs`: `WeatherCache` (relasi `belongs_to Field`), `WeatherCacheFactory`.

> **Catatan Serialisasi Kontrak:** Semua model/DTO yang dikirim ke Inertia atau JSON menggunakan penamaan `snake_case` persis seperti `resources/js/types/taniscope.ts` (termasuk `planting_date` dan `estimated_harvest_date` dalam format `"YYYY-MM-DD"`, serta `geojson` dan `payload_json` sebagai `serde_json::Value`).

---

### 5.3 Konfigurasi, Layanan Domain, & Aturan Bisnis

1. **Typed Config (`src/config/taniscope.rs`):**
   - Membaca variabel dari `.env` (sesuai `.env.example`) lewat `#[derive(Section)]`:
     - `OPEN_METEO_BASE_URL` (default `https://api.open-meteo.com/v1/forecast`)
     - `WEATHER_CACHE_TTL_MINUTES` (default `360`)
     - `DEMO_PETANI_EMAIL` (default `petani@taniscope.id`), `DEMO_PETANI_PASSWORD` (default `password123`)
     - `DEMO_ADMIN_EMAIL` (default `admin@taniscope.id`), `DEMO_ADMIN_PASSWORD` (default `password123`)
     - `DEMO_ENABLED` (default `true`)
2. **Open-Meteo Service (`src/services/open_meteo.rs`):**
   - `get_or_refresh_weather(field: &Field) -> WeatherCache`:
     1. Cek `weather_cache` berdasarkan `field.id`. Jika ada dan `laravel::now() - fetched_at < TTL`, langsung kembalikan.
     2. Jika kosong atau kedaluwarsa, panggil Open-Meteo memakai HTTP client Laravel Rust (timeout pendek ~5 detik agar demo tidak menggantung):
        `?latitude={lat}&longitude={lng}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max&timezone=Asia/Jakarta&forecast_days=7`
     3. Evaluasi 3 ambang `docs/BUSINESS.md`:
        - Banjir/genangan: ada hari dengan `precipitation_sum > 50.0`
        - Kekeringan/stres panas: `>= 5` hari berturut-turut `precipitation_sum < 1.0` DAN `temperature_2m_max > 35.0`
        - Angin kencang: ada hari dengan `wind_gusts_10m_max > 40.0`
        - Gabungkan pesan jika lebih dari satu risiko aktif.
     4. Upsert ke `weather_cache`, lalu panggil rekalkulasi status lahan (`actions::scouting::recalculate_field_status`).
     5. **Graceful Fallback:** Jika request gagal/timeout/status non-2xx/parse error:
        - Jika sudah ada baris `weather_cache` lama (stale), kembalikan baris tersebut tanpa error 500.
        - Jika belum pernah ada cache sama sekali, kembalikan & simpan fallback prakiraan 7 hari realistis dengan `has_warning: false` dan `warning_message: None` sehingga UI *Side Drawer* tetap tampil mulus.
3. **Mitigasi Scouting & Derivasi Status Lahan (`src/actions/scouting.rs`):**
   - `recommendation_for(issue_type, severity) -> &'static str`: memetakan penuh matriks 4×3 pada `docs/BUSINESS.md` Bagian 3.D.
   - `recalculate_field_status(field_id)`:
     - Ambil semua `scouting_reports` aktif (`status != 'selesai'`) dan `weather_cache.has_warning` (default `false` jika belum ada cache).
     - Terapkan aturan `docs/BUSINESS.md` Bagian 3.C:
       - `kritis` jika ada scouting aktif `severity == 'tinggi'`, ATAU (`severity == 'sedang'` && `has_warning`).
       - `waspada` jika ada scouting aktif (`sedang`/`rendah`), ATAU `has_warning`.
       - `sehat` selain itu.
     - Update `fields.status`.
4. **Normalisasi GeoJSON & Invalidasi Cache Cuaca (`src/actions/fields.rs`):**
   - Validasi struktur dasar GeoJSON (`Polygon` atau `Feature` berisi `Polygon` dengan ring tertutup minimal 4 titik).
   - Bulatkan seluruh koordinat `[lng, lat]` ke **5 angka desimal** (`(v * 100_000.0).round() / 100_000.0`) di sisi backend sebelum disimpan ke `JSONB` sebagai *defense-in-depth* penghemat payload.
   - *(Keputusan desain)* Jika `PUT /fields/{field}` mengubah `centroid_lat` atau `centroid_lng` (selisih `> 1e-6`), langsung hapus baris `weather_cache` milik lahan tersebut agar permintaan cuaca berikutnya tidak menampilkan data lokasi lama selama 6 jam.
5. **Dashboard Aggregation (`src/actions/dashboard.rs`):**
   - `build_dashboard_data(user: &User)`:
     - Scope lahan: `petani` → hanya `fields.user_id == user.id`; `admin` → semua lahan.
     - Hitung `DashboardKpi`:
       - `total_area_ha`, `total_fields`, `critical_fields_count`, `warning_fields_count`, `healthy_fields_count`, `total_estimated_yield_ton` dari lahan dalam scope.
       - *(Keputusan desain)* `open_scouting_count`: jumlah laporan scouting **aktif** (`status != 'selesai'`, yaitu `open` + `ditindaklanjuti`) pada lahan dalam scope — selaras dengan definisi laporan aktif di `docs/BUSINESS.md` §3.C.
       - *(Keputusan desain)* `avg_farmer_price_per_kg`: rata-rata aritmetika tidak berbobot (dibulatkan ke integer Rp) dari lahan dalam scope yang memiliki `farmer_price_per_kg > 0` (mengecualikan nilai default `0`; mengembalikan `0` jika belum ada lahan dengan harga `> 0`).
     - Susun `rainfall_series: Vec<{ date, precipitation_mm }>` dari rata-rata harian 7 hari pada `weather_cache` milik lahan dalam scope (jika belum ada cache, kembalikan array kosong `[]` tanpa error).
6. **Seeder & Muat Data Sampel (`src/actions/demo_seed.rs` & `database/seeders/mod.rs`):**
   - `seed_demo_users()` — idempoten (`first_or_create` berdasarkan email) membuat **3 akun**:
     1. `petani@taniscope.id` (`role: 'petani'`, `region: 'Indramayu'`) — akun tombol **`Demo Petani`**.
     2. `admin@taniscope.id` (`role: 'admin'`, `region: 'Jawa Barat'`) — akun tombol **`Demo Admin / Penyuluh`**.
     3. *(Keputusan desain)* `poktan2@taniscope.id` (`role: 'petani'`, `region: 'Subang'`, nama `"Poktan Makmur Subang"`) — akun petani kedua agar demo RBAC terlihat jelas: `Demo Petani` melihat lahan miliknya sendiri, lalu saat beralih ke `Demo Admin`, seluruh lahan lintas petani langsung muncul.
   - `seed_sample_dataset(admin_user: &User)` — idempoten (memanggil `seed_demo_users()` terlebih dulu, lalu cek duplikat berdasarkan `(user_id, name)` untuk `fields`, `(field_id, issue_type, lat, lng)` untuk `scouting_reports`, dan `(commodity, region)` untuk `market_prices`):
     - *(Keputusan desain — Kepemilikan Data Sampel)* Dari **12 poligon sawah sampel**: **7 lahan** dimiliki oleh `petani@taniscope.id` (mencakup ke-4 komoditas `Padi`, `Jagung`, `Cabai`, `Bawang Merah` dan ke-3 status `sehat`/`waspada`/`kritis`, disertai **4 laporan scouting** dan minimal 1 lahan dengan `has_warning = true`), sedangkan **5 lahan** lainnya dimiliki oleh `poktan2@taniscope.id` (disertai **2 laporan scouting** dan 1 lahan dengan `has_warning = true`). Semua `market_prices` (8 entri mencakup `surplus`, `aman`, `defisit` dan contoh di atas HET) dicatat dengan `updated_by = Some(admin_user.id)`.
     - *(Keputusan desain — Kontrak Opsional `database/data/`)* Jika Fawwaz nanti menambahkan `database/data/fields.json` (array objek berformat `FieldItem` + opsional `owner_email`) atau `database/data/market_prices.json` (array objek berformat `MarketPriceItem`), seeder memprioritaskan file tersebut; jika file belum ada, kosong, atau gagal di-parse (log warning tanpa crash), seeder otomatis memakai dataset bawaan Rust agar demo selalu berjalan.

---

### 5.4 Routing, Middleware, Auth, & Handler Kontrak

#### Middleware Web & Performa (`src/app.rs`, `src/http/middleware/`)
- **`HandleInertiaRequests`:**
  - `auth`: `{ "user": Option<UserInfo> }` (diambil dari sesi login aktif tanpa mengekspos `password` atau `remember_token`).
  - `flash`: `{ "success": Option<String>, "error": Option<String> }` (dari session/inertia flash).
- **Kompresi & Cache Header Aset Statis:**
  - Aktifkan kompresi HTTP (`gzip`/`brotli`) pada respons aplikasi (cek dukungan middleware bawaan `laravel-rust` / `tower-http` saat implementasi).
  - Pastikan aset ter-hash di `/build/*` dikirim dengan `Cache-Control: public, max-age=31536000, immutable` pada mode produksi (`APP_ENV=production`).
- **Hapus `example_middleware`** bawaan starter dari `src/app.rs` agar stack middleware bersih.

#### Peta Route & Handler (`src/routes/web.rs`, `src/http/handlers/`)
Mengikuti konvensi *resource-oriented thin handlers* Laravel Rust dan kontrak `docs/API_CONTRACT.md`:

| Method & Path | Handler Module | Akses | Ringkasan Perilaku |
| :--- | :--- | :--- | :--- |
| `GET /` | `home::index` | Publik | Render Inertia `"Home"` dengan `fields` (semua lahan publik read-only) & `market_prices` (terbaru per `recorded_at DESC`). |
| `GET /login` | `sessions::create` | Guest | `#[laravel::auth::page(login)]`, jika sudah login redirect `/map`; jika belum render Inertia `"Login"` dengan `demo_enabled`. |
| `POST /login` | `sessions::store` | Publik | Validasi `email` (required, email), `password` (required), `remember` (opsional `bool`, default `false`) + `throttle(Limit::per_minute(5))`, redirect `/map`. |
| `POST /login/demo` | `demo_sessions::store` | Publik *(boleh saat sudah login)* | *(Keputusan desain)* Jika `DEMO_ENABLED=false` kembalikan `403`. Jika aktif, boleh dipanggil baik oleh guest maupun user yang sudah login (untuk pindah peran 1-klik `Demo Petani ↔ Demo Admin` saat presentasi): validasi `role` (`"petani" \| "admin"`), pastikan akun demo tersedia via `seed_demo_users()`, ganti sesi & regenerate session ID, redirect `/map`. |
| `GET /register` | `registrations::create` | Guest | Jika sudah login redirect `/map`; jika belum render Inertia `"Register"`. |
| `POST /register` | `registrations::store` | Publik | *(Keputusan desain)* Validasi `name` (required, max 150), `email` (required, email, unique), `password` (required, min 8), `password_confirmation` (opsional — jika dikirim wajib sama dengan `password` agar tidak bentrok dengan form Fawwaz), `region` (opsional, default `"Indonesia"`). Simpan dengan `role = "petani"`, auto-login, redirect `/map`. |
| `POST /logout` | `sessions::destroy` | Auth | Akhiri sesi & regenerate token, redirect `/`. |
| `GET /map` | `map::index` | Auth (`petani`, `admin`) | Render Inertia `"Map"` dengan `fields` (ter-scope role), `scouting_reports` (ter-scope lahan), dan `market_prices` terbaru (dideduplikasi 1 baris terbaru per `(commodity, region)` agar ringan untuk perbandingan harga/HET di Side Drawer). `weather_map` **tidak** di-preload semua agar payload ringan di HP petani; dimuat on-demand via `GET /fields/{id}/weather`. |
| `POST /fields` | `fields::store` | Auth (`petani`, `admin`) | Validasi input `StoreField`, normalisasi GeoJSON 5 desimal, simpan dengan `user_id = user.id`, flash `success`, redirect `/map`. |
| `PUT /fields/{field}` | `fields::update` | Pemilik / `admin` | *(Keputusan desain)* `FieldPolicy::update`. Menggunakan input parsial `Sometimes<T>` sehingga edit metadata saja (tanpa kirim ulang `geojson`) maupun edit poligon penuh sama-sama valid. Field opsional `status: Sometimes<FieldStatus>` hanya diizinkan jika `user.is_admin()` (ditolak `403` jika `petani` mencoba mengubahnya; tetap akan dihitung ulang saat ada scouting/cuaca baru). Jika `geojson` berubah, normalisasi 5 desimal; jika `centroid_*` berubah, hapus `weather_cache` terkait. Flash `success`, redirect `/map`. |
| `DELETE /fields/{field}` | `fields::destroy` | Pemilik / `admin` | `FieldPolicy::delete`, hapus field (cascade scouting & weather), flash `success`, redirect `/map`. |
| `GET /fields/{field}/weather` | `field_weather::show` | Pemilik / `admin` | `FieldPolicy::view`, panggil `open_meteo::get_or_refresh_weather`, kembalikan JSON `WeatherCacheItem`. |
| `POST /fields/{field}/scouting` | `field_scouting::store` | Pemilik / `admin` | `ScoutingReportPolicy::create`, hitung `recommendation`, simpan laporan, rekalkulasi `fields.status`, flash `success`, redirect `/map`. |
| `PATCH /scouting/{scouting_report}/status` | `scouting_statuses::update` | `admin` | `ScoutingReportPolicy::update_status`, update status, rekalkulasi `fields.status`, flash `success`, redirect back / `/dashboard`. |
| `GET /dashboard` | `dashboard::index` | Auth (`petani`, `admin`) | Render Inertia `"Dashboard"` dengan `kpi`, `fields`, `scouting_reports`, `market_prices` (terurut `recorded_at DESC`), `rainfall_series` (ter-scope role). |
| `POST /demo/seed` | `demo_seeds::store` | `admin` | *(Keputusan desain)* Jika `DEMO_ENABLED=false` kembalikan `403`. Otorisasi `admin`, jalankan `actions::demo_seed::seed_sample_dataset(&user)`, flash `success`, redirect back / `/dashboard`. |
| `GET /prices` | `market_prices::index` | `admin` | Otorisasi `admin`, render Inertia `"Prices"` dengan `market_prices` (terurut `recorded_at DESC, id DESC`). |
| `POST /prices` | `market_prices::store` | `admin` | `MarketPricePolicy::manage`, simpan baris baru (`market_prices` tanpa `UNIQUE(commodity, region)` sesuai `ERD.md` agar mendukung histori/banyak wilayah) dengan `updated_by = Some(user.id)` dan `recorded_at = laravel::now()`, flash `success`, redirect `/prices`. |
| `PUT /prices/{market_price}` | `market_prices::update` | `admin` | `MarketPricePolicy::manage`, update entri, `updated_by = Some(user.id)`, & `recorded_at = laravel::now()`, flash `success`, redirect `/prices`. |
| `DELETE /prices/{market_price}` | `market_prices::destroy` | `admin` | `MarketPricePolicy::manage`, hapus entri, flash `success`, redirect `/prices`. |

> **Catatan `.env.example`:** Tambahkan key `DEMO_ENABLED=true` ke `.env.example` saat implementasi agar seluruh variabel yang dibaca `src/config/taniscope.rs` terdokumentasi untuk tim & ZimaOS.

#### Status HTTP Error & Validasi
- Unauthenticated pada route web (`GET /map`, `/dashboard`, `/prices`, dll.): redirect ke `/login`; untuk endpoint JSON `GET /fields/{field}/weather` (dengan header `Accept: application/json`): `401`.
- Unauthorized (`petani` mengakses lahan petani lain atau endpoint khusus `admin`): `403 Forbidden` (sesuai `docs/API_CONTRACT.md` Bagian 5).
- Validasi gagal (`Valid<T>`): otomatis `422` pada JSON atau redirect back dengan errors Inertia.

---

### 5.5 Lingkungan PostgreSQL Lokal & Strategi Pengujian

Karena Supabase dari Fawwaz belum tersedia saat ini:
1. **Lokal / VM Development & Test:**
   - Gunakan instance PostgreSQL lokal (misal service `postgresql` di Linux/VM atau container Postgres) dengan `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/taniscope_dev` (dan `.env.testing` untuk test DB) di file `.env` lokal yang di-gitignore.
   - Begitu Fawwaz mengirimkan `DATABASE_URL` Supabase **Session Pooler (port `5432`)**, tim cukup mengganti nilai di `.env` dan menjalankan migration + seeder tanpa perubahan kode sedikit pun.
2. **Suite Feature Tests (`tests/`):**
   - `tests/auth.rs`: login, register (default role `petani`), quick demo login (`petani` & `admin`), logout, throttle.
   - `tests/fields.rs`: CRUD fields, pembulatan GeoJSON 5 desimal, isolasi cross-tenant (`petani` A tidak bisa edit/hapus/lihat cuaca lahan `petani` B → `403`; `admin` bisa akses semua), validasi `area_ha <= 0` / komoditas invalid.
   - `tests/scouting.rs`: create scouting + verifikasi teks rekomendasi otomatis 4×3 + perubahan status lahan (`sehat` → `waspada` → `kritis`), update status hanya `admin` (`petani` → `403`), balik ke `sehat` saat semua laporan `selesai` dan tidak ada warning cuaca.
   - `tests/weather.rs`: fetch Open-Meteo dengan `client::fake()`, verifikasi 3 ambang risiko (banjir, kekeringan 5 hari berturut-turut, angin kencang), cache hit dalam 6 jam, refresh setelah `app.travel(7.hours())`, dan *graceful fallback* saat Open-Meteo error 500/timeout.
   - `tests/prices.rs`: akses publik `/` melihat harga, CRUD `/prices` hanya `admin` (`petani` → `403`).
   - `tests/dashboard.rs` & `tests/demo_seed.rs`: verifikasi kalkulasi KPI & `rainfall_series` per role (`petani` vs `admin`), serta idempotensi `POST /demo/seed` (hanya `admin`).
3. **Verifikasi Build Frontend:**
   - Jalankan `npm run types:check`, `npm run check`, dan `npm run build` setelah perapian `package.json` & `vite.config.ts` untuk memverifikasi chunking (`vendor-map`, `vendor-charts`) dan bebas error TypeScript/lint.

---

## 6. Diserahkan ke Implementer (*Left to the Builder*)

- Sintaks eksak pemisahan chunk di `vite.config.ts` untuk `vite-plus` (`manualChunks` / `advancedChunks` Rolldown) sesuai versi `@voidzero-dev/vite-plus-core` yang terpasang, diverifikasi langsung lewat output `npm run build`.
- API persis `laravel-rust 0.5.0` untuk schema builder (`jsonb`, `check`, `date`, `double_precision`), HTTP compression middleware, static cache headers, dan `client::fake()`, yang harus dibaca langsung dari dokumentasi lokal crate melalui `node .agents/skills/writing-laravel-rust-apps/scripts/docs-path.mjs`.
- Koordinat detail 12 poligon sampel bawaan pada `src/actions/demo_seed.rs` (selama realistis di sentra pertanian Jawa Barat/Jawa Tengah dan valid secara GeoJSON).
- Apakah perlu membuat stub minimal halaman Inertia (`Home.tsx`, `Login.tsx`, `Register.tsx`, `Map.tsx`, `Dashboard.tsx`, `Prices.tsx`) atau cukup menguji nama komponen lewat `assert_inertia().component(...)` tanpa menyentuh `resources/js/pages/` — **default: jangan menyentuh `resources/js/pages/`** agar tidak konflik dengan branch `feat/ui-fawwaz`, kecuali `npm run build` atau test secara teknis mensyaratkan keberadaan file komponen halaman.
