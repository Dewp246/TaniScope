# TaniScope Backend & Lightweight Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete Laravel Rust (`0.5.0`) backend (5 PostgreSQL migrations, typed models/policies/factories, 18 contract routes, RBAC, Open-Meteo 6h cache with graceful fallback, field scouting mitigation + status derivation, dashboard aggregation, idempotent demo seeder, HTTP compression/caching) and clean up the lightweight frontend build configuration for low-end farmer devices.

**Architecture:** Lean monolith on `laravel-rust 0.5.0` (Tokio + Axum + Inertia v3 + PostgreSQL) with resource-oriented thin handlers in `src/http/handlers/`, domain actions in `src/actions/`, Open-Meteo client in `src/services/open_meteo.rs`, and colocation of `#[model]` + `#[policy]` + `#[factory]` per file in `src/models/`. Frontend build keeps `@inertiajs/vite` per-page splitting, replaces full `@turf/turf` with modular `@turf/area` + `@turf/centroid`, isolates heavy vendors (`leaflet`, `recharts`) into separate chunks, and loads field weather on demand via `GET /fields/{field}/weather`.

**Tech Stack:** Rust (`edition = "2024"`, `rustc >= 1.99`), `laravel-rust 0.5.0` (`database-postgres`), `tower-http 0.6` (`compression-gzip`, `compression-br`), PostgreSQL (local for dev/test; Supabase Session Pooler port `5432` in shared/prod), Node 22+, Vite Plus (`vp`), `@turf/area`, `@turf/centroid`.

**Spec:** `docs/superpowers/specs/2026-12-25-backend-foundation-design.md`

## Global Constraints

- **Toolchain & Framework:** `laravel-rust 0.5.0` (`database-postgres`), Rust `>= 1.99`. Always consult bundled docs via `node .agents/skills/writing-laravel-rust-apps/scripts/docs-path.mjs` before guessing any framework API.
- **Laravel Rust Idioms:** Use `Valid<T>` (`#[laravel::input]`) and `Query<T>` (`#[laravel::query]`) — never raw Axum `Form`/`Json`/`Query`. Read time via `laravel::now()`, config via `src/config/`, and test via `#[laravel::test]` with `refresh_database()`.
- **Database Compatibility:** Must work on PostgreSQL with prepared statements (Supabase Session Pooler port `5432`, never `6543`). All schema changes go through forward-only Rust migrations in `database/migrations/`. Keep starter column `users.password` (`PasswordHash`, `#[serde(skip)]`) for native `#[derive(Authenticatable)]`.
- **API & Props Contract:** Strict English `snake_case` field names matching `docs/API_CONTRACT.md` and `resources/js/types/taniscope.ts`. Never change `<TaniMapProps>`. Never leak `password` or `remember_token`.
- **Ownership Boundaries:** Only edit `src/`, `database/migrations/`, `database/seeders/`, `tests/`, `Cargo.toml`, `Cargo.lock`, `.env.example`, `docs/ERD.md` (note on `users.password`), plus agreed shared frontend config (`package.json`, `package-lock.json`, `vite.config.ts`, `resources/views/app.html`, `public/manifest.json`). Do **not** touch `resources/js/pages/*`, `resources/js/components/*`, `resources/js/layouts/*`, `resources/css/*`, `Dockerfile`, or `docker-compose.yml`.
- **Low-End Device Limits:** No `@turf/turf` full package, no `jsPDF`/`html2canvas`, no Service Worker offline queue, no Inertia SSR. GeoJSON coordinates rounded to 5 decimal places. `/map` never preloads `weather_map` for all fields.
- **Git Discipline:** Work on `feat/backend-abil`; never push to `main`; never commit `.env` or `.env.testing`.

## Review Focus

1. **Malformed or non-closed GeoJSON polygon (`POST /fields` & `PUT /fields/{field}`):** Sending `type: "Point"`, empty coordinates, ring `< 4` points, or non-finite/out-of-range coordinates (`|lat| > 90` or `|lng| > 180`) must return `422` validation error without panicking or saving corrupt JSONB. *(Pinned in Task 4)*
2. **Open-Meteo failure with zero prior cache (`GET /fields/{field}/weather`):** When Open-Meteo returns `500` or times out on a brand-new field with no row in `weather_cache`, the handler must return HTTP `200` with a valid 7-day fallback `WeatherCacheItem` (`has_warning: false`) and persist it rather than returning `500`. *(Pinned in Task 5)*
3. **Combined scouting + weather status precedence (`POST /fields/{field}/scouting` & `PATCH /scouting/{id}/status`):** A field with active `sedang` scouting AND `weather_cache.has_warning == true` escalates to `kritis`; resolving that scouting to `selesai` while `has_warning` remains `true` lowers status to `waspada` (not `sehat`), and only clearing both returns it to `sehat`. *(Pinned in Task 6)*
4. **Unpriced fields (`farmer_price_per_kg == 0`) & empty weather cache on `/dashboard`:** `DashboardKpi.avg_farmer_price_per_kg` must ignore `0` values (returning `0` without division-by-zero if none are `> 0`) and `rainfall_series` must return `[]` cleanly when no `weather_cache` rows exist. *(Pinned in Task 7)*
5. **Repeated `POST /demo/seed` idempotency & malformed `database/data/fields.json`:** Triggering `/demo/seed` twice must not duplicate users, fields, scouting reports, or market prices; a malformed `database/data/fields.json` must log a warning and fall back cleanly to the built-in 12-field dataset instead of failing with `500`. *(Pinned in Task 8)*

---

## File Structure Map

- **Shared Build & Env Config:**
  - Modify: `.env.example`, `package.json`, `package-lock.json`, `vite.config.ts`, `resources/views/app.html`, `Cargo.toml`, `docs/ERD.md`
  - Create: `public/manifest.json`
- **Database & Seeders:**
  - Create: `database/migrations/2026_12_25_000001_add_role_and_region_to_users_table.rs`
  - Create: `database/migrations/2026_12_25_000002_create_fields_table.rs`
  - Create: `database/migrations/2026_12_25_000003_create_scouting_reports_table.rs`
  - Create: `database/migrations/2026_12_25_000004_create_market_prices_table.rs`
  - Create: `database/migrations/2026_12_25_000005_create_weather_cache_table.rs`
  - Modify: `database/seeders/mod.rs`
- **Core Rust Backend (`src/`):**
  - Modify: `src/lib.rs`, `src/app.rs`, `src/config/mod.rs`, `src/models/mod.rs`, `src/models/user.rs`, `src/http/middleware/mod.rs`, `src/http/middleware/handle_inertia_requests.rs`, `src/http/handlers/mod.rs`, `src/routes/web.rs`
  - Create: `src/config/taniscope.rs`
  - Create: `src/models/field.rs`, `src/models/scouting_report.rs`, `src/models/market_price.rs`, `src/models/weather_cache.rs`
  - Create: `src/services/mod.rs`, `src/services/open_meteo.rs`
  - Create: `src/actions/mod.rs`, `src/actions/fields.rs`, `src/actions/scouting.rs`, `src/actions/dashboard.rs`, `src/actions/demo_seed.rs`
  - Create: `src/http/handlers/home.rs`, `sessions.rs`, `demo_sessions.rs`, `registrations.rs`, `map.rs`, `fields.rs`, `field_weather.rs`, `field_scouting.rs`, `scouting_statuses.rs`, `dashboard.rs`, `demo_seeds.rs`, `market_prices.rs`
- **Feature Tests (`tests/`):**
  - Create: `tests/models.rs`, `tests/auth.rs`, `tests/fields.rs`, `tests/weather.rs`, `tests/scouting.rs`, `tests/prices.rs`, `tests/dashboard.rs`, `tests/demo_seed.rs`
  - Modify: `tests/welcome.rs` (verify `/` still passes with new `Home` handler)

---

### Task 1: Local PostgreSQL Environment & Lightweight Frontend Build Foundation

**Files:**
- Modify: `.env.example`
- Modify: `package.json`, `package-lock.json`
- Modify: `vite.config.ts`
- Modify: `resources/views/app.html`
- Create: `public/manifest.json`
- Local (gitignored): `.env`, `.env.testing`

**Interfaces:**
- Consumes: Existing `package.json`, `vite.config.ts`, `resources/views/app.html`, `src/testing.rs`
- Produces: Running local PostgreSQL (`taniscope_dev` + `taniscope_test`) ready for `cargo test`; modular `@turf/area` + `@turf/centroid` dependencies; vendor chunk splitting (`vendor-map`, `vendor-charts`, `vendor-react`) in `vite.config.ts`; non-blocking font loading + `public/manifest.json`; `DEMO_ENABLED=true` in `.env.example`.

- [ ] **Step 1: Provision local PostgreSQL and configure gitignored `.env` / `.env.testing`**

Install/start PostgreSQL locally (via `sudo apt-get update && sudo apt-get install -y postgresql` and `sudo service postgresql start`), set password `postgres` for user `postgres`, and create databases `taniscope_dev` and `taniscope_test`. Create gitignored `.env` (from `.env.example` with `APP_KEY` generated and `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/taniscope_dev`) and `.env.testing` (`DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/taniscope_test`). Verify `.env` and `.env.testing` are ignored by git (`git status` must not show them).

- [ ] **Step 2: Verify baseline Rust tests run cleanly against local PostgreSQL**

Run: `cargo test`
Expected: PASS (`tests/welcome.rs` and `tests/api.rs` pass).

- [ ] **Step 3: Add `DEMO_ENABLED=true` to `.env.example`**

Append `DEMO_ENABLED=true` under the `# Demo Mode Accounts` section in `.env.example`.

- [ ] **Step 4: Replace `@turf/turf` with `@turf/area` and `@turf/centroid` in `package.json`**

Run: `npm uninstall @turf/turf && npm install @turf/area @turf/centroid`
Verify `package.json` no longer lists `@turf/turf` and includes `@turf/area` and `@turf/centroid`.

- [ ] **Step 5: Configure vendor chunk splitting in `vite.config.ts`**

Inspect `@voidzero-dev/vite-plus-core` build output options (`build.rollupOptions.output.manualChunks` or `build.rolldownOptions.output.advancedChunks`) and configure separate vendor chunks:
- `vendor-map`: matches `leaflet`, `leaflet-draw`, `@turf/area`, `@turf/centroid`
- `vendor-charts`: matches `recharts`
- `vendor-react`: matches `react`, `react-dom`, `@inertiajs/react`

- [ ] **Step 6: Add non-blocking font `display=swap` and PWA manifest**

In `resources/views/app.html`:
- Append `&display=swap` to the Bunny Fonts `<link rel="stylesheet">` URL.
- Add `<meta name="theme-color" content="#5C6F2B">` and `<link rel="manifest" href="/manifest.json">`.

Create `public/manifest.json` with:
- `name`: `"TaniScope — WebGIS Pertanian Presisi"`
- `short_name`: `"TaniScope"`
- `start_url`: `"/"`, `display`: `"standalone"`
- `background_color`: `"#F5EFE3"`, `theme_color`: `"#5C6F2B"`
- `icons`: reference `/favicon.ico` (`sizes: "64x64 32x32 24x24 16x16"`, `type: "image/x-icon"`).

- [ ] **Step 7: Verify frontend typecheck, lint, and production build**

Run: `npm run types:check && npm run check && npm run build`
Expected: All 3 exit 0, and `public/build/manifest.json` contains split chunks without bundling `@turf/turf`.

- [ ] **Step 8: Commit Task 1**

```bash
git add -- .env.example package.json package-lock.json vite.config.ts resources/views/app.html public/manifest.json
git commit -m "chore: setup lightweight frontend chunks, modular turf, and PWA manifest"
```

---

### Task 2: Config, Database Migrations, Typed Models, Policies & Factories

**Files:**
- Create: `src/config/taniscope.rs`
- Modify: `src/config/mod.rs`
- Create: `database/migrations/2026_12_25_000001_add_role_and_region_to_users_table.rs`
- Create: `database/migrations/2026_12_25_000002_create_fields_table.rs`
- Create: `database/migrations/2026_12_25_000003_create_scouting_reports_table.rs`
- Create: `database/migrations/2026_12_25_000004_create_market_prices_table.rs`
- Create: `database/migrations/2026_12_25_000005_create_weather_cache_table.rs`
- Modify: `src/models/user.rs`, `src/models/mod.rs`
- Create: `src/models/field.rs`, `src/models/scouting_report.rs`, `src/models/market_price.rs`, `src/models/weather_cache.rs`
- Modify: `docs/ERD.md` (add short alignment note that `users.password` maps to native Laravel Rust `PasswordHash`)
- Test: `tests/models.rs`

**Interfaces:**
- Consumes: Starter `users` migration (`0001_01_01_000000_create_users_table.rs`), `laravel::config::Section`, `laravel::model::*`, `laravel::auth::policy`
- Produces:
  - `crate::config::taniscope::TaniscopeConfig` (fields: `open_meteo_base_url: String`, `weather_cache_ttl_minutes: i64`, `demo_enabled: bool`, `demo_petani_email: String`, `demo_petani_password: String`, `demo_admin_email: String`, `demo_admin_password: String`)
  - `crate::models::{User, UserInfo, UserFactory}` (`User::is_admin(&self) -> bool`, `User::to_user_info(&self) -> UserInfo`, `UserFactory::petani(self)`, `UserFactory::admin(self)`)
  - `crate::models::{Field, FieldPolicy, FieldFactory}` (`FieldPolicy::{view, create, update, delete}`)
  - `crate::models::{ScoutingReport, ScoutingReportPolicy, ScoutingReportFactory}` (`ScoutingReportPolicy::{create, update_status}`)
  - `crate::models::{MarketPrice, MarketPricePolicy, MarketPriceFactory}` (`MarketPricePolicy::manage`)
  - `crate::models::{WeatherCache, WeatherCacheFactory}`

- [ ] **Step 1: Write failing tests in `tests/models.rs`**

Write `#[laravel::test]` tests covering:
- `migrations_enforce_schema_and_relationships`: creates `User::factory().petani()`, `Field::factory().for_(Field::user, &petani)`, `ScoutingReport::factory()`, `WeatherCache::factory()`, and `MarketPrice::factory()`; verifies eager loading (`Field::query().with((Field::user, Field::scouting_reports, Field::weather_cache))`) and `ON DELETE CASCADE` when deleting the `Field` removes its `ScoutingReport` and `WeatherCache`.
- `field_and_resource_policies_enforce_rbac`: verifies `FieldPolicy::{view, update, delete}` allows owner `petani` and `admin`, denies other `petani`; `ScoutingReportPolicy::update_status` and `MarketPricePolicy::manage` allow only `admin`.
- `user_info_omits_secrets`: serializes `User::to_user_info()` to `serde_json::Value` and asserts exact keys `id`, `name`, `email`, `role`, `region` with no `password` or `remember_token`.

- [ ] **Step 2: Run test to verify it fails**

Run: `cargo test --test models`
Expected: FAIL with missing modules/types (`Field`, `ScoutingReport`, `MarketPrice`, `WeatherCache`).

- [ ] **Step 3: Implement `src/config/taniscope.rs` and register in `src/config/mod.rs`**

Define `#[derive(Debug, Clone, Section)] pub struct TaniscopeConfig` reading `OPEN_METEO_BASE_URL` (default `"https://api.open-meteo.com/v1/forecast"`), `WEATHER_CACHE_TTL_MINUTES` (default `360`), `DEMO_ENABLED` (default `true`), `DEMO_PETANI_EMAIL` (default `"petani@taniscope.id"`), `DEMO_PETANI_PASSWORD` (default `"password123"`), `DEMO_ADMIN_EMAIL` (default `"admin@taniscope.id"`), `DEMO_ADMIN_PASSWORD` (default `"password123"`). Register `pub mod taniscope;` in `src/config/mod.rs` and check `<docs>/configuration.md` to confirm section registration.

- [ ] **Step 4: Implement the 5 forward-only PostgreSQL migrations**

Using `tx.schema()` (`table.enumeration`, `table.jsonb`, `table.date`, `table.double`, `table.integer`, `table.boolean`, `table.text`, `table.timestamp_tz`, `table.timestamps_tz`, `table.foreign_id`, `table.check`, `table.index`):
1. `2026_12_25_000001_add_role_and_region_to_users_table.rs`: `alter("users", ...)` adding `role` (`enumeration("role", ["petani", "admin"]).default("petani")`) and `region` (`string("region").length(150).default("Indonesia")`).
2. `2026_12_25_000002_create_fields_table.rs`: all columns from `docs/ERD.md` (`user_id` FK cascade, `commodity` enum `["Padi", "Jagung", "Cabai", "Bawang Merah"]`, `planting_date` & `estimated_harvest_date` `date`, `area_ha` double `check > 0`, `estimated_yield_ton` double default `0.0` `check >= 0`, `farmer_price_per_kg` integer default `0` `check >= 0`, `status` enum `["sehat", "waspada", "kritis"]` default `"sehat"`, `geojson` `jsonb`, `centroid_lat`/`centroid_lng` double, `timestamps_tz()`) + indexes on `user_id`, `status`, `commodity`.
3. `2026_12_25_000003_create_scouting_reports_table.rs`: `field_id` FK cascade, `user_id` FK restrict, `lat`/`lng` double, `issue_type` enum `["hama", "genangan", "kekeringan", "penyakit"]`, `severity` enum `["rendah", "sedang", "tinggi"]`, `notes` text default `""`, `recommendation` text default `""`, `status` enum `["open", "ditindaklanjuti", "selesai"]` default `"open"`, `timestamps_tz()` + index `["field_id", "status"]`.
4. `2026_12_25_000004_create_market_prices_table.rs`: `commodity` enum, `region` string(150), `avg_farmer_price`/`market_price`/`het_price` integer `check >= 0`, `stock_status` enum `["surplus", "aman", "defisit"]` default `"aman"`, `updated_by` nullable FK `references("users").null_on_delete()`, `recorded_at` `timestamp_tz` default current, `timestamps_tz()` + index `["commodity", "region"]`.
5. `2026_12_25_000005_create_weather_cache_table.rs`: `field_id` unique FK `references("fields").cascade_on_delete()`, `payload_json` `jsonb`, `has_warning` boolean default `false`, `warning_message` text nullable, `fetched_at` `timestamp_tz`, `timestamps_tz()`.

Add a 2-line note to `docs/ERD.md` clarifying that `users.password` is kept instead of `password_hash` for native `laravel-rust` `Authenticatable` support.

- [ ] **Step 5: Implement models, policies, and factories in `src/models/`**

Implement:
- `src/models/user.rs`: add `#[default] pub role: String`, `#[default] pub region: String`, `pub fn is_admin(&self) -> bool`, `#[derive(Debug, Clone, Serialize)] pub struct UserInfo { pub id: u64, pub name: String, pub email: String, pub role: String, pub region: String }`, `pub fn to_user_info(&self) -> UserInfo`, and `UserFactory::{petani, admin}`.
- `src/models/field.rs`: `Field` (`id: u64`, `user_id: u64`, `planting_date: Date`, `estimated_harvest_date: Date`, `area_ha: f64`, `estimated_yield_ton: f64`, `farmer_price_per_kg: i32`, `status: String`, `geojson: serde_json::Value`, `centroid_lat: f64`, `centroid_lng: f64`, relationships `user: BelongsTo<User>`, `scouting_reports: HasMany<ScoutingReport>`, `weather_cache: HasOne<WeatherCache>`), `FieldPolicy`, `FieldFactory`.
- `src/models/scouting_report.rs`: `ScoutingReport`, `ScoutingReportPolicy` (`create(user: &User, field: &Field) -> bool`, `update_status(user: &User) -> bool`), `ScoutingReportFactory`.
- `src/models/market_price.rs`: `MarketPrice` (`updated_by: Option<u64>`, `recorded_at: Timestamp`), `MarketPricePolicy` (`manage(user: &User) -> bool`), `MarketPriceFactory`.
- `src/models/weather_cache.rs`: `WeatherCache` (`payload_json: serde_json::Value`, `has_warning: bool`, `warning_message: Option<String>`, `fetched_at: Timestamp`), `WeatherCacheFactory`.
- Re-export all types from `src/models/mod.rs`.

- [ ] **Step 6: Run tests to verify they pass**

Run: `cargo test --test models`
Expected: PASS (all 3 tests green).

- [ ] **Step 7: Commit Task 2**

```bash
git add -- src/config/ src/models/ database/migrations/ tests/models.rs docs/ERD.md
git commit -m "db(migration): add TaniScope schema, typed models, policies, and config"
```

---

### Task 3: Shared Inertia Middleware, HTTP Compression, Static Caching & Auth / Quick Demo Routes

**Files:**
- Modify: `Cargo.toml`, `Cargo.lock`
- Modify: `src/lib.rs`, `src/app.rs`
- Modify: `src/http/middleware/handle_inertia_requests.rs`, `src/http/middleware/mod.rs`
- Create: `src/actions/mod.rs`, `src/actions/demo_seed.rs` (initial `seed_demo_users()` + `DemoUsers` struct)
- Create: `src/http/handlers/sessions.rs`, `src/http/handlers/demo_sessions.rs`, `src/http/handlers/registrations.rs`
- Modify: `src/http/handlers/mod.rs`, `src/routes/web.rs`
- Test: `tests/auth.rs`

**Interfaces:**
- Consumes: `TaniscopeConfig`, `User`, `UserInfo`, `UserFactory` from Task 2
- Produces:
  - `crate::actions::demo_seed::{DemoUsers, seed_demo_users() -> laravel::Result<DemoUsers>}`
  - `crate::http::middleware::{HandleInertiaRequests, cache_static_assets}`
  - Routes: `GET /login`, `POST /login`, `POST /login/demo`, `GET /register`, `POST /register`, `POST /logout`
  - Shared Inertia props: `auth: { user: Option<UserInfo> }`, `flash: { success: Option<String>, error: Option<String> }`

- [ ] **Step 1: Write failing tests in `tests/auth.rs`**

Write `#[laravel::test]` tests covering:
- `login_page_renders_with_demo_enabled_and_redirects_authenticated_users`: guest gets Inertia `"Login"` with `demo_enabled == true` and `auth.user == null`; authenticated user gets redirected to `/map`.
- `users_can_register_with_optional_region_and_optional_password_confirmation`:
  - `POST /register` without `region` or `password_confirmation` creates user with `role == "petani"`, `region == "Indonesia"`, logs in, redirects to `/map`.
  - `POST /register` with mismatched `password_confirmation` fails validation on `password_confirmation` / `password`.
- `users_can_login_and_logout`: valid credentials redirect `/map` and populate shared `auth.user`; invalid password fails validation; `POST /logout` ends session and redirects `/`.
- `quick_demo_login_works_for_guests_and_allows_switching_roles`:
  - Guest posts `{ "role": "petani" }` to `POST /login/demo` → redirects `/map`, signed in as `petani@taniscope.id`.
  - Authenticated `petani` posts `{ "role": "admin" }` to `POST /login/demo` → redirects `/map`, session switched to `admin@taniscope.id`.
- `quick_demo_login_returns_403_when_demo_disabled`: with `DEMO_ENABLED=false`, `POST /login/demo` returns `403`.
- `static_build_assets_receive_immutable_cache_headers_and_compression_is_wired`: verifies `cache_static_assets` sets `cache-control: public, max-age=31536000, immutable` for `/build/*` responses (tested directly or via app request).

- [ ] **Step 2: Run test to verify it fails**

Run: `cargo test --test auth`
Expected: FAIL with missing routes/handlers.

- [ ] **Step 3: Add `tower-http` compression & configure middleware in `src/app.rs` and `src/http/middleware/`**

- Add `tower-http = { version = "0.6", features = ["compression-gzip", "compression-br"] }` to `Cargo.toml`.
- Update `HandleInertiaRequests::share` to read `Auth<User>` (via `request`) and share `auth: { user: Option<UserInfo> }` and `flash: { success: Option<String>, error: Option<String> }` (check `<docs>/inertia.md` for `inertia::flash` + session flash reading so both Inertia flash and `props.flash` stay consistent).
- Replace `example_middleware` in `src/http/middleware/mod.rs` with `#[middleware] pub async fn cache_static_assets(request: Request, next: Next) -> Response`: if request method is `GET`/`HEAD`, path starts with `"/build/"`, and `response.status().is_success()`, insert header `Cache-Control: public, max-age=31536000, immutable`.
- In `src/app.rs`, register global `layer(CompressionLayer::new())` and `cache_static_assets`, and keep `inertia::middleware(HandleInertiaRequests)` in `web`.

- [ ] **Step 4: Implement `seed_demo_users()` and Auth Handlers**

- Create `src/actions/mod.rs` and `src/actions/demo_seed.rs` (register `pub mod actions;` in `src/lib.rs`) with `pub struct DemoUsers { pub petani: User, pub petani_two: User, pub admin: User }` and `pub async fn seed_demo_users() -> laravel::Result<DemoUsers>` (idempotent lookup by email using `TaniscopeConfig` credentials + second farmer `poktan2@taniscope.id` `"Poktan Makmur Subang"` in `"Subang"`).
- Create `src/http/handlers/sessions.rs`:
  - `#[laravel::auth::page(login)] pub async fn create()` → `inertia::render("Login", props! { demo_enabled })`
  - `pub async fn store(auth: Auth<User>, Valid(form): Valid<LoginInput>)` (`email`, `password`, optional `remember: Option<bool>`, `auth.attempt(...).throttle(Limit::per_minute(5))`, redirect `"/map"`)
  - `pub async fn destroy(auth: Auth<User>)` → `auth.logout().await?`, redirect `"/"`
- Create `src/http/handlers/demo_sessions.rs`:
  - `pub async fn store(auth: Auth<User>, Valid(form): Valid<DemoLoginInput>)` (`role` in `["petani", "admin"]`): check `TaniscopeConfig::demo_enabled` (return `403` if false), call `seed_demo_users().await?`, `auth.login(&target_user).await?`, redirect `"/map"`. (Not wrapped in `RedirectIfAuthenticated` so role-switching works while signed in.)
- Create `src/http/handlers/registrations.rs`:
  - `pub async fn create()` → `inertia::render("Register", props! {})`
  - `pub async fn store(auth: Auth<User>, Valid(form): Valid<RegisterInput>)`: `name` (required, max 150), `email` (required, email, unique `User::email`), `password` (required, min 8), `password_confirmation: Option<String>` (if `Some(c)` and `c != password`, reject with validation error on `password_confirmation`), `region: Option<String>` (default `"Indonesia"`). Create user with `role: "petani"`, `auth.login(&user).await?`, redirect `"/map"`.
- Register routes in `src/routes/web.rs`:
  - `route.middleware(RedirectIfAuthenticated).group(...)` for `GET /login`, `GET /register`
  - Public `POST /login`, `POST /login/demo`, `POST /register`
  - `route.middleware(Authenticate).group(...)` for `POST /logout`

- [ ] **Step 5: Run tests to verify they pass**

Run: `cargo test --test auth`
Expected: PASS (all auth & middleware tests green).

- [ ] **Step 6: Commit Task 3**

```bash
git add -- Cargo.toml Cargo.lock src/ tests/auth.rs
git commit -m "feat(api): add auth, quick demo login, Inertia shared props, and HTTP compression"
```

---

### Task 4: Public Landing (`/`), Workspace (`/map`), Field CRUD & GeoJSON Normalization

**Files:**
- Create: `src/actions/fields.rs`
- Create: `src/http/handlers/home.rs`, `src/http/handlers/map.rs`, `src/http/handlers/fields.rs`
- Modify: `src/actions/mod.rs`, `src/http/handlers/mod.rs`, `src/routes/web.rs`
- Test: `tests/fields.rs`, `tests/welcome.rs`

**Interfaces:**
- Consumes: `Field`, `FieldPolicy`, `ScoutingReport`, `MarketPrice`, `WeatherCache`, `User` from Task 2; `Authenticate` routes from Task 3
- Produces:
  - `crate::actions::fields::validate_and_round_geojson(value: &serde_json::Value) -> Result<serde_json::Value, String>`
  - `crate::actions::fields::latest_market_prices_per_pair() -> laravel::Result<Vec<MarketPrice>>`
  - Routes: `GET /`, `GET /map`, `POST /fields`, `PUT /fields/{field}`, `DELETE /fields/{field}`

- [ ] **Step 1: Write failing tests in `tests/fields.rs`**

Write `#[laravel::test]` tests covering:
- `home_page_renders_public_fields_and_market_prices_for_guests`: `GET /` returns Inertia `"Home"` with `fields` and `market_prices`.
- `map_page_scopes_fields_by_role_and_omits_preloaded_weather_map`:
  - Guest `GET /map` redirects to `/login`.
  - `petani` sees only own `fields` & their `scouting_reports` + `market_prices`; `weather_map` is NOT eagerly preloaded.
  - `admin` sees all farmers' `fields` & `scouting_reports`.
- `petani_can_create_field_and_geojson_coordinates_are_rounded_to_5_decimals`: `POST /fields` with 8-decimal coordinates stores `user_id == petani.id`, `status == "sehat"`, and GeoJSON coordinates rounded to 5 decimals (`108.32012345` → `108.32012`), redirects to `/map` with `flash.success`.
- `invalid_or_non_closed_geojson_is_rejected_with_422` *(Review Focus #1)*: `POST /fields` with `{"type":"Point","coordinates":[108.3,-6.3]}`, ring with `< 4` points, non-closed ring, or out-of-range latitude (`-95.0`) fails validation on `geojson` (`422` for JSON / validation error for form).
- `put_fields_supports_partial_metadata_update_and_invalidates_weather_cache_on_centroid_move`:
  - Partial `PUT /fields/{field}` updating only `farmer_price_per_kg` succeeds without requiring `geojson` and preserves existing `weather_cache`.
  - `PUT /fields/{field}` changing `centroid_lat`/`centroid_lng` deletes the existing `weather_cache` row for that field.
- `field_update_and_delete_enforce_ownership_and_admin_status_override`:
  - `petani` B gets `403` on `PUT` and `DELETE` of `petani` A's field.
  - `petani` A gets `403` when attempting to manually set `status` in `PUT /fields/{field}`.
  - `admin` can update any field including manual `status: "waspada"` and delete any field.

- [ ] **Step 2: Run test to verify it fails**

Run: `cargo test --test fields`
Expected: FAIL with missing handlers/routes.

- [ ] **Step 3: Implement `src/actions/fields.rs`**

Implement:
- `pub fn validate_and_round_geojson(value: &serde_json::Value) -> Result<serde_json::Value, String>`:
  - Accepts either GeoJSON `Polygon` (`type == "Polygon"`, `coordinates` array of rings) or `Feature` (`type == "Feature"`, `geometry.type == "Polygon"`).
  - Validates each ring has `>= 4` positions, every `[lng, lat]` pair is finite with `-180.0 <= lng <= 180.0` and `-90.0 <= lat <= 90.0`, and first position equals last position (closed ring).
  - Rounds every `[lng, lat]` number to 5 decimal places (`(n * 100_000.0).round() / 100_000.0`) and returns the normalized `serde_json::Value`.
- `pub async fn latest_market_prices_per_pair() -> laravel::Result<Vec<MarketPrice>>`: queries `MarketPrice` ordered by `recorded_at DESC, id DESC` and keeps the first row per `(commodity, region)` tuple.

- [ ] **Step 4: Implement handlers `home.rs`, `map.rs`, `fields.rs` and wire routes**

- `src/http/handlers/home.rs`: `index()` loads all `Field` (latest first) and `MarketPrice` (ordered by `recorded_at DESC, id DESC`), renders `inertia::render("Home", props! { fields, market_prices })`.
- `src/http/handlers/map.rs`: `index(Authenticated(user): Authenticated<User>)` scopes `fields` (`user.is_admin()` → all, else `Field::user_id.eq(user.id)`), loads matching `scouting_reports` for those field IDs and `latest_market_prices_per_pair()`, renders `inertia::render("Map", props! { fields, scouting_reports, market_prices })`.
- `src/http/handlers/fields.rs`:
  - `store(Authenticated(user): Authenticated<User>, Valid(form): Valid<StoreField>)`: validates `name`, `region`, `commodity` (`in(["Padi", "Jagung", "Cabai", "Bawang Merah"])`), `planting_date`, `estimated_harvest_date`, `area_ha` (`> 0.0`), `estimated_yield_ton` (`>= 0.0`), `farmer_price_per_kg` (`>= 0`), `geojson` (custom rule calling `validate_and_round_geojson`), `centroid_lat` (`-90..=90`), `centroid_lng` (`-180..=180`). Persists with `user_id = user.id`, `status = "sehat"`, flashes `"success"`, redirects `"/map"`.
  - `update(Authenticated(user): Authenticated<User>, mut field: Field, Valid(form): Valid<UpdateField>)`: authorizes `FieldPolicy::update`, rejects `403` if `form.status` is `Present` and `!user.is_admin()`, uses `Sometimes<T>` for all updatable fields, validates/rounds `geojson` if present, deletes `WeatherCache` for `field.id` if `centroid_lat` or `centroid_lng` shifted by `> 1e-6`, updates record, flashes `"success"`, redirects `"/map"`.
  - `destroy(Authenticated(user): Authenticated<User>, field: Field)`: authorizes `FieldPolicy::delete`, deletes field, flashes `"success"`, redirects `"/map"`.
- Update `src/routes/web.rs` replacing `welcome::show` on `/` with `home::index`, and adding `/map`, `POST /fields`, `PUT /fields/{field}`, `DELETE /fields/{field}` inside `Authenticate` group.

- [ ] **Step 5: Run tests to verify they pass**

Run: `cargo test --test fields --test welcome`
Expected: PASS (all field tests and `tests/welcome.rs` pass).

- [ ] **Step 6: Commit Task 4**

```bash
git add -- src/ tests/fields.rs tests/welcome.rs
git commit -m "feat(api): add home, map workspace, field CRUD, and GeoJSON normalization"
```

---

### Task 5: Open-Meteo Weather Service, 6-Hour Cache & Graceful Fallback

**Files:**
- Create: `src/services/mod.rs`, `src/services/open_meteo.rs`
- Create: `src/http/handlers/field_weather.rs`
- Modify: `src/lib.rs`, `src/http/handlers/mod.rs`, `src/routes/web.rs`
- Test: `tests/weather.rs`

**Interfaces:**
- Consumes: `TaniscopeConfig`, `Field`, `FieldPolicy`, `WeatherCache` from Task 2
- Produces:
  - `crate::services::open_meteo::evaluate_weather_warnings(payload: &serde_json::Value) -> (bool, Option<String>)`
  - `crate::services::open_meteo::get_or_refresh_weather(field: &Field) -> laravel::Result<WeatherCache>`
  - `crate::services::open_meteo::fallback_weather_payload(lat: f64, lng: f64) -> serde_json::Value`
  - Route: `GET /fields/{field}/weather` (returns JSON `WeatherCacheItem`)

- [ ] **Step 1: Write failing tests in `tests/weather.rs`**

Write `#[laravel::test]` tests using `let http = client::fake();` and `app.travel(...)`:
- `weather_endpoint_fetches_open_meteo_caches_for_6_hours_and_refreshes_after_ttl`:
  - First `GET /fields/{id}/weather` calls Open-Meteo once, persists `weather_cache`, returns `200` JSON with `field_id`, `payload_json`, `has_warning`, `warning_message`, `fetched_at`.
  - Second call within 6h hits DB cache (HTTP client count stays `1`).
  - After `app.travel(7.hours())`, next call refreshes from Open-Meteo (HTTP client count becomes `2`).
- `weather_thresholds_detect_flood_drought_and_high_wind`:
  - `precipitation_sum` containing `55.0` → `has_warning == true`, message mentions `>50 mm/hari`.
  - 5 consecutive days with `precipitation_sum < 1.0` AND `temperature_2m_max > 35.0` → `has_warning == true`, message mentions `>35°C` (4 consecutive days does NOT trigger drought).
  - `wind_gusts_10m_max` containing `45.0` → `has_warning == true`, message mentions `>40 km/jam`.
- `weather_falls_back_to_stale_cache_when_open_meteo_fails`: expired `weather_cache` + faked Open-Meteo `500` → returns `200` with existing stale cached payload.
- `weather_returns_200_fallback_payload_when_open_meteo_fails_with_no_prior_cache` *(Review Focus #2)*: fresh field with no `weather_cache` + faked Open-Meteo `500` → returns `200` JSON with valid 7-day `daily` arrays, `has_warning == false`, `warning_message == null`, and persists a `weather_cache` row.
- `weather_endpoint_enforces_auth_and_ownership`: guest JSON request gets `401`; other `petani` gets `403`; `admin` gets `200`.

- [ ] **Step 2: Run test to verify it fails**

Run: `cargo test --test weather`
Expected: FAIL with missing `services::open_meteo` / route.

- [ ] **Step 3: Implement `src/services/open_meteo.rs` and `src/http/handlers/field_weather.rs`**

- Register `pub mod services;` in `src/lib.rs`.
- In `src/services/open_meteo.rs`:
  - `evaluate_weather_warnings(payload)`: implements the exact 3 thresholds from `docs/BUSINESS.md` §3.B (`precipitation_sum > 50.0`, `>= 5` consecutive days `precipitation_sum < 1.0 && temperature_2m_max > 35.0`, `wind_gusts_10m_max > 40.0`) and joins active warning messages with `" "`.
  - `fallback_weather_payload(lat, lng)`: builds a deterministic 7-day Open-Meteo-shaped JSON starting from `laravel::now()` (`Asia/Jakarta`, moderate rain/temp/wind below warning thresholds).
  - `get_or_refresh_weather(field)`:
    1. Check existing `WeatherCache` for `field.id`; return immediately if `laravel::now().duration_since(cache.fetched_at)` is `< ttl_minutes` (`TaniscopeConfig`).
    2. Call `client::get(&config.open_meteo_base_url).query([...]).timeout(5.seconds()).await` requesting `temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max`, `timezone=Asia/Jakarta`, `forecast_days=7`.
    3. On success + valid `daily` payload: evaluate warnings, upsert `weather_cache` (`fetched_at = laravel::now()`), return updated row.
    4. On HTTP/timeout/parse error: log warning; if stale cache exists return it; else upsert & return `fallback_weather_payload` with `has_warning = false`.
- In `src/http/handlers/field_weather.rs`:
  - `show(Authenticated(user): Authenticated<User>, field: Field)`: authorizes `FieldPolicy::view`, calls `open_meteo::get_or_refresh_weather(&field)`, returns `Json(weather_cache_item)` matching `WeatherCacheItem` (`field_id`, `payload_json`, `has_warning`, `warning_message`, `fetched_at`).
- Wire `GET /fields/{field}/weather` in `src/routes/web.rs` (protected by `Authenticate`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `cargo test --test weather`
Expected: PASS (all 5 tests green).

- [ ] **Step 5: Commit Task 5**

```bash
git add -- src/ tests/weather.rs
git commit -m "feat(api): add Open-Meteo weather service with 6h cache and graceful fallback"
```

---

### Task 6: Field Scouting, 4×3 Mitigation Matrix & Automatic Field Status Recalculation

**Files:**
- Create: `src/actions/scouting.rs`
- Create: `src/http/handlers/field_scouting.rs`, `src/http/handlers/scouting_statuses.rs`
- Modify: `src/actions/mod.rs`, `src/services/open_meteo.rs` (trigger `recalculate_field_status` after weather warning upsert), `src/http/handlers/mod.rs`, `src/routes/web.rs`
- Test: `tests/scouting.rs`

**Interfaces:**
- Consumes: `Field`, `ScoutingReport`, `ScoutingReportPolicy`, `WeatherCache` from Task 2; `open_meteo::get_or_refresh_weather` from Task 5
- Produces:
  - `crate::actions::scouting::recommendation_for(issue_type: &str, severity: &str) -> &'static str`
  - `crate::actions::scouting::recalculate_field_status(field_id: u64) -> laravel::Result<String>`
  - Routes: `POST /fields/{field}/scouting`, `PATCH /scouting/{scouting_report}/status`

- [ ] **Step 1: Write failing tests in `tests/scouting.rs`**

Write `#[laravel::test]` tests covering:
- `mitigation_matrix_covers_all_12_issue_severity_combinations`: unit/integration assertions verifying every combination of `("hama" | "genangan" | "kekeringan" | "penyakit") × ("rendah" | "sedang" | "tinggi")` returns the exact non-empty Indonesian mitigation guidance from `docs/BUSINESS.md` §3.D.
- `creating_scouting_report_populates_recommendation_and_updates_field_status`:
  - `petani` posts `issue_type: "hama", severity: "rendah"` to own field → persists report with `status: "open"`, exact `recommendation`, updates field status `"sehat"` → `"waspada"`, redirects `/map`.
  - Posting `severity: "tinggi"` escalates field status to `"kritis"`.
- `combined_scouting_and_weather_warning_status_precedence` *(Review Focus #3)*:
  - Field with `weather_cache.has_warning == true` starts at `"waspada"`.
  - Adding active `severity: "sedang"` scouting escalates field status to `"kritis"`.
  - `admin` patches that scouting report to `status: "selesai"` while `has_warning == true` → field status becomes `"waspada"` (NOT `"sehat"`).
  - Clearing `weather_cache.has_warning = false` and recalculating returns field status to `"sehat"`.
- `scouting_routes_enforce_rbac`:
  - `petani` B gets `403` posting scouting on `petani` A's field.
  - `petani` gets `403` on `PATCH /scouting/{id}/status`.
  - `admin` can create scouting on any field and update status (`open` → `ditindaklanjuti` → `selesai`).

- [ ] **Step 2: Run test to verify it fails**

Run: `cargo test --test scouting`
Expected: FAIL with missing `actions::scouting` / routes.

- [ ] **Step 3: Implement `src/actions/scouting.rs` and hook into `src/services/open_meteo.rs`**

- `recommendation_for(issue_type, severity) -> &'static str`: exact 4×3 match table copied verbatim from `docs/BUSINESS.md` §3.D.
- `recalculate_field_status(field_id: u64) -> laravel::Result<String>`:
  - Query active `ScoutingReport` rows for `field_id` where `status != "selesai"`.
  - Query `WeatherCache` for `field_id` (`has_warning = cache.map(|c| c.has_warning).unwrap_or(false)`).
  - Apply `docs/BUSINESS.md` §3.C:
    - `"kritis"` if any active report has `severity == "tinggi"` OR (any active report has `severity == "sedang"` && `has_warning`)
    - `"waspada"` if any active report exists OR `has_warning`
    - `"sehat"` otherwise
  - Update `fields.status` and return the new status string.
- Call `crate::actions::scouting::recalculate_field_status(field.id).await?` inside `open_meteo::get_or_refresh_weather` whenever a fresh weather fetch updates `weather_cache`.

- [ ] **Step 4: Implement `field_scouting.rs` and `scouting_statuses.rs` handlers and wire routes**

- `src/http/handlers/field_scouting.rs`: `store(Authenticated(user): Authenticated<User>, field: Field, Valid(form): Valid<StoreScoutingReport>)` — authorizes `ScoutingReportPolicy::create(&user, &field)`, validates `lat` (`-90..=90`), `lng` (`-180..=180`), `issue_type`, `severity`, optional `notes` (default `""`), sets `recommendation = recommendation_for(...)`, creates report (`status = "open"`), calls `recalculate_field_status(field.id)`, flashes `"success"`, redirects `"/map"`.
- `src/http/handlers/scouting_statuses.rs`: `update(Authenticated(user): Authenticated<User>, mut report: ScoutingReport, Valid(form): Valid<UpdateScoutingStatus>)` — authorizes `ScoutingReportPolicy::update_status(&user)`, validates `status` in `["open", "ditindaklanjuti", "selesai"]`, updates report, calls `recalculate_field_status(report.field_id)`, flashes `"success"`, redirects back / `"/dashboard"`.
- Wire `POST /fields/{field}/scouting` and `PATCH /scouting/{scouting_report}/status` in `src/routes/web.rs`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `cargo test --test scouting --test weather`
Expected: PASS (all scouting & weather tests green).

- [ ] **Step 6: Commit Task 6**

```bash
git add -- src/ tests/scouting.rs
git commit -m "feat(api): add field scouting, 4x3 mitigation rules, and auto status recalculation"
```

---

### Task 7: Market Prices CRUD (`/prices`) & Role-Scoped Dashboard Aggregation (`/dashboard`)

**Files:**
- Create: `src/http/handlers/market_prices.rs`
- Create: `src/actions/dashboard.rs`
- Create: `src/http/handlers/dashboard.rs`
- Modify: `src/actions/mod.rs`, `src/http/handlers/mod.rs`, `src/routes/web.rs`
- Test: `tests/prices.rs`, `tests/dashboard.rs`

**Interfaces:**
- Consumes: `Field`, `ScoutingReport`, `MarketPrice`, `MarketPricePolicy`, `WeatherCache`, `User` from Task 2
- Produces:
  - `crate::actions::dashboard::{DashboardKpi, RainfallPoint, DashboardData, build_dashboard_data(user: &User) -> laravel::Result<DashboardData>}`
  - Routes: `GET /prices`, `POST /prices`, `PUT /prices/{market_price}`, `DELETE /prices/{market_price}`, `GET /dashboard`

- [ ] **Step 1: Write failing tests in `tests/prices.rs` and `tests/dashboard.rs`**

In `tests/prices.rs`:
- `admin_can_crud_market_prices_and_changes_reflect_on_home`: `GET /prices` renders `"Prices"`; `POST /prices` stores `updated_by == Some(admin.id)` and `recorded_at`; `PUT /prices/{id}` updates price & refreshes `recorded_at`; `DELETE /prices/{id}` removes row; `GET /` reflects updated prices.
- `petani_is_forbidden_from_prices_management`: `GET /prices`, `POST /prices`, `PUT /prices/{id}`, `DELETE /prices/{id}` all return `403` for `petani`.

In `tests/dashboard.rs`:
- `dashboard_scopes_kpis_and_rainfall_series_by_role`: creates fields for `petani` A and `petani` B + scouting reports (`open`, `ditindaklanjuti`, `selesai`) + weather caches; asserts `petani` A sees only own totals & `open_scouting_count` (counting `open` + `ditindaklanjuti`, excluding `selesai`), while `admin` sees combined totals across all farmers and averaged 7-day `rainfall_series`.
- `dashboard_handles_unpriced_fields_and_empty_weather_cache` *(Review Focus #4)*:
  - When all fields have `farmer_price_per_kg == 0` and no `weather_cache` rows exist: `kpi.avg_farmer_price_per_kg == 0` and `rainfall_series == []`.
  - When one field has `farmer_price_per_kg == 0` and another has `7000`: `kpi.avg_farmer_price_per_kg == 7000` (zeros excluded).

- [ ] **Step 2: Run tests to verify they fail**

Run: `cargo test --test prices --test dashboard`
Expected: FAIL with missing handlers/routes.

- [ ] **Step 3: Implement `src/http/handlers/market_prices.rs`**

Implement `index`, `store`, `update`, `destroy`:
- Every action checks `MarketPricePolicy::manage(&user)` (`403` for non-admin).
- `StoreMarketPrice` / `UpdateMarketPrice` validate `commodity` (`["Padi", "Jagung", "Cabai", "Bawang Merah"]`), `region` (required, max 150), `avg_farmer_price >= 0`, `market_price >= 0`, `het_price >= 0`, `stock_status` (`["surplus", "aman", "defisit"]`).
- `store` & `update` set `updated_by = Some(user.id)` and `recorded_at = laravel::now()`, flash `"success"`, redirect `"/prices"`.
- `index` returns `inertia::render("Prices", props! { market_prices })` ordered by `recorded_at DESC, id DESC`.

- [ ] **Step 4: Implement `src/actions/dashboard.rs` and `src/http/handlers/dashboard.rs`**

- `DashboardKpi` fields matching `docs/API_CONTRACT.md` (`total_area_ha`, `total_fields`, `critical_fields_count`, `warning_fields_count`, `healthy_fields_count`, `total_estimated_yield_ton`, `avg_farmer_price_per_kg`, `open_scouting_count`).
- `RainfallPoint { pub date: String, pub precipitation_mm: f64 }`.
- `build_dashboard_data(user)`:
  - Scope `fields` by role (`admin` = all, `petani` = `user_id == user.id`), load matching `scouting_reports`, `weather_cache`, and `market_prices` (`recorded_at DESC, id DESC`).
  - `open_scouting_count`: count where `status != "selesai"`.
  - `avg_farmer_price_per_kg`: mean of `farmer_price_per_kg` over fields with `farmer_price_per_kg > 0` rounded to nearest `i32` (`0` if empty).
  - `rainfall_series`: aggregate `(date -> sum, count)` across `payload_json["daily"]["time"]` & `precipitation_sum`, sorted ascending by date, rounded to 1 decimal place (`[]` if no weather caches).
- `src/http/handlers/dashboard.rs`: `index(Authenticated(user): Authenticated<User>)` renders `inertia::render("Dashboard", props! { kpi, fields, scouting_reports, market_prices, rainfall_series })`.
- Wire `/prices`, `/prices/{market_price}`, and `/dashboard` in `src/routes/web.rs`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `cargo test --test prices --test dashboard`
Expected: PASS (all price & dashboard tests green).

- [ ] **Step 6: Commit Task 7**

```bash
git add -- src/ tests/prices.rs tests/dashboard.rs
git commit -m "feat(api): add admin market prices CRUD and role-scoped dashboard aggregation"
```

---

### Task 8: Idempotent Demo Sample Seeder (`POST /demo/seed` & CLI Seeder) & Full Verification

**Files:**
- Modify: `src/actions/demo_seed.rs`
- Create: `src/http/handlers/demo_seeds.rs`
- Modify: `database/seeders/mod.rs`
- Modify: `src/http/handlers/mod.rs`, `src/routes/web.rs`
- Test: `tests/demo_seed.rs`

**Interfaces:**
- Consumes: `seed_demo_users()`, `DemoUsers` from Task 3; `Field`, `ScoutingReport`, `MarketPrice`, `WeatherCache` from Task 2; `recommendation_for`, `recalculate_field_status` from Task 6; `evaluate_weather_warnings` from Task 5; `validate_and_round_geojson` from Task 4
- Produces:
  - `crate::actions::demo_seed::{SeedSummary, seed_sample_dataset(admin: &User) -> laravel::Result<SeedSummary>, seed_sample_dataset_from_dir(admin: &User, data_dir: &Path) -> laravel::Result<SeedSummary>}`
  - Route: `POST /demo/seed` (admin only, respects `DEMO_ENABLED`)
  - Default `database/seeders/mod.rs` invoking `seed_demo_users()` + `seed_sample_dataset()`

- [ ] **Step 1: Write failing tests in `tests/demo_seed.rs`**

Write `#[laravel::test]` tests covering:
- `admin_can_seed_sample_dataset_idempotently` *(Review Focus #5)*:
  - `admin` calls `POST /demo/seed` → creates 3 users (`petani@taniscope.id`, `poktan2@taniscope.id`, `admin@taniscope.id`), 12 fields (7 owned by `petani@taniscope.id`, 5 by `poktan2@taniscope.id`), 6 scouting reports, 12 weather caches (at least 2 with `has_warning == true`), and 8 market prices (including `surplus`, `aman`, `defisit`, and at least 1 `market_price > het_price`).
  - Calling `POST /demo/seed` a second time leaves all table counts unchanged (zero duplicates).
- `malformed_database_data_json_falls_back_to_builtin_dataset` *(Review Focus #5)*: calling `seed_sample_dataset_from_dir(&admin, &temp_dir)` where `temp_dir/fields.json` contains `"{ invalid json"` succeeds without error and seeds the 12 built-in fields.
- `demo_seed_enforces_admin_role_and_demo_enabled_flag`: `petani` gets `403`; with `DEMO_ENABLED=false`, `admin` gets `403`.
- `end_to_end_demo_role_switch_flow`: after seeding, `Demo Petani` on `GET /map` sees 7 fields, then switching via `POST /login/demo` (`admin`) sees all 12 fields on `GET /map` and `GET /dashboard`.

- [ ] **Step 2: Run test to verify it fails**

Run: `cargo test --test demo_seed`
Expected: FAIL with missing `seed_sample_dataset` / route.

- [ ] **Step 3: Implement `seed_sample_dataset` in `src/actions/demo_seed.rs`, handler `demo_seeds.rs`, and `database/seeders/mod.rs`**

- `seed_sample_dataset(admin)` delegates to `seed_sample_dataset_from_dir(admin, Path::new("database/data"))`.
- Loader tries reading `data_dir/fields.json` and `data_dir/market_prices.json`; on missing/empty/parse error, logs `tracing::warn!` and uses the built-in realistic Indonesian dataset (Indramayu, Subang, Brebes, Garut — 12 polygons across `Padi`, `Jagung`, `Cabai`, `Bawang Merah`: 7 for `petani@taniscope.id` covering `sehat`/`waspada`/`kritis`, 5 for `poktan2@taniscope.id`; 6 scouting reports with computed `recommendation`; 12 `weather_cache` rows with 2 having `has_warning = true`; 8 `market_prices` entries with `updated_by = Some(admin.id)`).
- Idempotency keys: `(user_id, name)` for `fields`, `(field_id, issue_type, lat, lng)` for `scouting_reports`, `field_id` for `weather_cache`, `(commodity, region)` for `market_prices`. Call `recalculate_field_status` for each seeded field so statuses strictly obey `docs/BUSINESS.md`.
- `src/http/handlers/demo_seeds.rs`: `store(Authenticated(user): Authenticated<User>)` — returns `403` if `!config.demo_enabled || !user.is_admin()`, runs `seed_sample_dataset(&user).await?`, flashes `"success"`, redirects back / `"/dashboard"`.
- Update `database/seeders/mod.rs` default seeder to call `seed_demo_users()` and `seed_sample_dataset(&users.admin)`.
- Wire `POST /demo/seed` in `src/routes/web.rs`.

- [ ] **Step 4: Run full backend & frontend verification suite**

Run:
```bash
cargo test
cargo clippy --all-targets
npm run types:check
npm run check
npm run build
```
Expected: All Rust tests pass (0 failures), `cargo clippy` clean, frontend typecheck/lint/build succeed.

- [ ] **Step 5: Commit Task 8**

```bash
git add -- src/ database/seeders/mod.rs tests/demo_seed.rs
git commit -m "feat(api): add idempotent demo sample seeder and end-to-end verification"
```
