# Backend Integration & Deploy Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align the TaniScope Laravel Rust backend with Fawwaz's newly merged frontend (`ff1e84d`) and sample datasets, harden production proxy/host/cache settings for ZimaOS + Cloudflare Tunnel, resolve the 4 remaining minor backend items, and verify full-stack build and tests end-to-end.

**Architecture:** All changes stay strictly inside Abil's backend/tests/env area plus shared docs (`docs/API_CONTRACT.md`, `docs/DEPLOYMENT.md`), requiring zero new database migrations and zero edits to Dewangga's `Dockerfile`/`docker-compose.yml` or Fawwaz's UI pages. Production proxy/host hardening lives in `src/app.rs`, seeder file resolution in `src/actions/demo_seed.rs` prioritizes Fawwaz's `database/data/*_sample.json` with safe fallback, and handler guards use Laravel Rust `#[validate(authorize(...))]` and explicit date-range validation.

**Tech Stack:** Laravel Rust `0.5.0` (Tokio + Axum), Inertia.js v3, PostgreSQL 16 (Supabase Session Pooler port `5432` compatible), Vite Plus + React 19 + TypeScript.

**Spec:** [docs/superpowers/specs/2026-12-26-backend-integration-readiness-design.md](../specs/2026-12-26-backend-integration-readiness-design.md)

## Global Constraints

- Stay strictly within Abil's folder ownership (`src/`, `database/seeders/`, `tests/`, `.env.example`, and shared `docs/`); do NOT modify `Dockerfile`, `docker-compose.yml`, `resources/js/pages/`, `resources/js/layouts/`, `resources/js/components/`, or `resources/css/`.
- Zero new database migrations and zero breaking changes to existing JSON contracts (`snake_case`, `het_price: 0` allowed, `props.flash`, `WeatherCacheItem`, `DashboardProps`).
- Do NOT relax `TrustHosts` to `"*"` — production must only trust `APP_URL`'s host (and subdomains for non-IP/non-localhost hosts) plus loopback `127.0.0.1` and `localhost`.
- Never commit `.env` or `.env.testing`; never push to `main`.
- Final gate must pass: `cargo clippy --all-targets -- -D warnings`, `cargo test`, and `npm ci && npm run types:check && npm run check && npm run build`.

## Review Focus

1. **Production `TrustHosts` with Docker healthcheck & edge-case `APP_URL`:** In `APP_ENV=production` with `APP_URL=https://taniscope.example.com`, `GET /up` from `Host: 127.0.0.1:8000` and `Host: taniscope.example.com` must return `200`, while `Host: evil.example` must return `400`; `trusted_hosts_for_app_url` must also handle ports, IP hosts, and empty/malformed URLs without panicking or generating invalid `*.127.0.0.1` patterns (pinned in Task 1).
2. **Partial `PUT /fields/{field}` creating inverted harvest/planting dates:** Updating only `planting_date` (to after existing `estimated_harvest_date`) or only `estimated_harvest_date` (to before existing `planting_date`) must return `422` on `estimated_harvest_date`, while equal dates (`harvest == planting`) remain valid (pinned in Task 2).
3. **Non-admin (`petani`) sending invalid payload to admin endpoints (`POST /prices`, `PATCH /scouting/{id}/status`):** Must fail with `403 Forbidden` (policy runs before input rules), not `422` (pinned in Task 2).
4. **Invalid rows or dangling `field_id` in `database/data/scouting_reports_sample.json`:** Invalid enum/bounds values fall back to built-in scouting specs without a `500` DB CHECK error, and unmapped `field_id` entries are skipped safely without a foreign-key error (pinned in Task 3).
5. **Repeated `POST /demo/seed` against Fawwaz's real `database/data/*_sample.json`:** Must remain idempotent with exact counts (15 fields: 6 owned by `petani@taniscope.id` and 9 by `poktan2@taniscope.id`, 12 market prices, 5 scouting reports, 15 weather caches) and non-empty `"source"` metadata (pinned in Task 3).

---

### Task 1: Production Proxy, Host Trust, Static Asset Cache Scope, & `.env.example`

**Files:**
- Modify: `src/app.rs`
- Modify: `src/http/middleware/mod.rs`
- Modify: `.env.example`
- Create: `tests/production_readiness.rs`

**Interfaces:**
- Produces: `pub fn trusted_hosts_for_app_url(app_url: &str) -> Vec<String>` in `src/app.rs` (re-exported via `src/lib.rs` as `app::trusted_hosts_for_app_url` for unit testing).
- Modifies: `cache_static_assets` in `src/http/middleware/mod.rs` to match `/build/assets/` instead of `/build/`.

- [ ] **Step 1: Write failing tests in `tests/production_readiness.rs`**

Create `tests/production_readiness.rs` with 3 tests:
- `trusted_hosts_helper_extracts_app_host_subdomain_and_loopback`:
  - `app::trusted_hosts_for_app_url("https://taniscope.example.com:8443/path")` contains `"taniscope.example.com"`, `"*.taniscope.example.com"`, `"127.0.0.1"`, `"localhost"`.
  - `app::trusted_hosts_for_app_url("http://127.0.0.1:8000")` contains `"127.0.0.1"`, `"localhost"` and does NOT contain `"*.127.0.0.1"`.
  - `app::trusted_hosts_for_app_url("")` contains `"127.0.0.1"` and `"localhost"`.
- `production_trust_hosts_allows_loopback_healthcheck_and_app_url_while_rejecting_untrusted_host`:
  - Build an app via `app::configure().with_env([("APP_ENV", "production"), ("APP_URL", "https://taniscope.example.com"), ("APP_DEBUG", "false")]).create()` (check exact `ApplicationBuilder` test env override or test `TrustHosts::only(app::trusted_hosts_for_app_url("https://taniscope.example.com"))` via `app.get("/up").header("Host", ...)` if `APP_ENV` is forced to `testing` under `#[laravel::test]`). Verify `Host: 127.0.0.1:8000` → `200`, `Host: taniscope.example.com` → `200`, `Host: evil.example` → `400`.
- `static_cache_header_applies_only_to_build_assets_not_manifest`:
  - Create a temporary file in `public/build/assets/` (or verify existing built asset + `public/build/manifest.json` after ensuring `public/build/` exists or writing a fixture file and cleaning up): `GET /build/assets/...` has `Cache-Control: public, max-age=31536000, immutable`, while `GET /build/manifest.json` does NOT have `immutable`.

- [ ] **Step 2: Run test to verify it fails**

Run: `cargo test --test production_readiness`
Expected: FAIL (`trusted_hosts_for_app_url` not defined; `/build/manifest.json` currently receives `immutable`).

- [ ] **Step 3: Implement `trusted_hosts_for_app_url`, `trust_proxies`/`trust_hosts`, cache scope, and `.env.example`**

- In `src/app.rs`:
  - Add `pub fn trusted_hosts_for_app_url(app_url: &str) -> Vec<String>`: strip optional `http://` or `https://`, take authority before `/`, strip userinfo before `@`, strip `:port` (handling IPv6 brackets if any), lowercase; start with `["127.0.0.1", "localhost"]`; if parsed host is non-empty and not already present, push `host`, and if it is not an IP address (`host.parse::<std::net::IpAddr>().is_err()`) and not `"localhost"`, also push `format!("*.{host}")`.
  - In `configure()` `.with_middleware(|middleware, config| ...)`: add `middleware.trust_proxies(["*"]);` and `middleware.trust_hosts(trusted_hosts_for_app_url(&config.app.url));`.
- In `src/lib.rs`: re-export `pub use app::{configure, create, trusted_hosts_for_app_url};`.
- In `src/http/middleware/mod.rs`: change `request.uri().path().starts_with("/build/")` to `request.uri().path().starts_with("/build/assets/")`.
- In `.env.example`: replace `PORT=8000` with `SERVER_HOST=0.0.0.0` and `SERVER_PORT=8000`.
- Update `tests/auth.rs` `static_build_assets_receive_immutable_cache_headers` if it requested a path directly under `/build/` instead of `/build/assets/`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cargo test --test production_readiness --test auth`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add -- src/app.rs src/lib.rs src/http/middleware/mod.rs .env.example tests/production_readiness.rs tests/auth.rs
git commit -m "fix(deploy): add trusted proxies/hosts for Cloudflare Tunnel and narrow static asset cache"
```

---

### Task 2: Demo Admin Redirect, Weather Source Marker, & Handler Hardening

**Files:**
- Modify: `src/http/handlers/demo_sessions.rs`
- Modify: `src/services/open_meteo.rs`
- Modify: `src/http/handlers/fields.rs`
- Modify: `src/http/handlers/market_prices.rs`
- Modify: `src/http/handlers/scouting_statuses.rs`
- Modify: `src/http/handlers/mod.rs`
- Delete: `src/http/handlers/welcome.rs`
- Modify: `tests/auth.rs`, `tests/weather.rs`, `tests/fields.rs`, `tests/prices.rs`, `tests/scouting.rs`, `tests/demo_seed.rs`

**Interfaces:**
- Modifies: `POST /login/demo` (`role: "admin"` → `302 /dashboard`, `role: "petani"` → `302 /map`).
- Modifies: `weather_cache.payload_json` root object always includes `"source": "open-meteo"` (live fetch) or `"source": "fallback"` (synthetic fallback).
- Modifies: `MarketPriceInput` uses `#[validate(authorize(MarketPricePolicy::manage))]` and `UpdateScoutingStatus` uses `#[validate(authorize(ScoutingReportPolicy::update_status))]`.

- [ ] **Step 1: Write/update failing tests across `tests/auth.rs`, `tests/demo_seed.rs`, `tests/weather.rs`, `tests/fields.rs`, `tests/prices.rs`, `tests/scouting.rs`**

- `tests/auth.rs` & `tests/demo_seed.rs`: update Demo Admin `POST /login/demo` (`{ "role": "admin" }`) redirect assertion from `"/map"` to `"/dashboard"` (keep `petani` → `"/map"`).
- `tests/weather.rs`:
  - Assert live Open-Meteo response stored in `GET /fields/{id}/weather` has `body["payload_json"]["source"] == "open-meteo"`.
  - Assert synthetic fallback response when Open-Meteo fails with no prior cache has `body["payload_json"]["source"] == "fallback"`.
- `tests/fields.rs`: add `field_rejects_harvest_date_before_planting_date_on_store_and_partial_update`:
  - `POST /fields` with `planting_date: "2027-02-01"`, `estimated_harvest_date: "2027-01-15"` → `422` with error on `estimated_harvest_date`.
  - `POST /fields` with equal dates `"2027-01-15"` / `"2027-01-15"` → redirect `/map`.
  - `PUT /fields/{id}` updating only `planting_date: "2027-03-01"` (after existing `estimated_harvest_date`) → `422` on `estimated_harvest_date`.
  - `PUT /fields/{id}` updating only `estimated_harvest_date: "2026-09-01"` (before existing `planting_date`) → `422` on `estimated_harvest_date`.
- `tests/prices.rs`: add assertion in `petani_is_forbidden_from_prices_management` that `POST /prices` by `petani` with an invalid body (`{ "commodity": "Invalid", "market_price": -5 }`) returns `403` (not `422`).
- `tests/scouting.rs`: add assertion in `scouting_routes_enforce_rbac` that `PATCH /scouting/{id}/status` by `petani` with an invalid body (`{ "status": "bogus" }`) returns `403` (not `422`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `cargo test --no-fail-fast --test auth --test demo_seed --test weather --test fields --test prices --test scouting`
Expected: FAIL on all newly added/updated assertions.

- [ ] **Step 3: Implement the 5 targeted backend edits**

- `src/http/handlers/demo_sessions.rs`: redirect `admin` to `"/dashboard"` and `petani` to `"/map"`.
- `src/services/open_meteo.rs`:
  - In `fallback_weather_payload`: add `"source": "fallback"` at the root of the returned JSON object.
  - In `get_or_refresh_weather`: when `parsed_payload` is `Some(mut payload)`, insert `"source": "open-meteo"` into `payload.as_object_mut()` before saving.
- `src/http/handlers/fields.rs`:
  - In `store()`: if `form.estimated_harvest_date < form.planting_date`, return `invalid!(estimated_harvest_date => "Perkiraan tanggal panen tidak boleh lebih awal dari tanggal tanam.");`.
  - In `update()`: after computing `next_planting_date` and `next_harvest_date`, if `next_harvest_date < next_planting_date`, return the same `invalid!(estimated_harvest_date => ...)`.
- `src/http/handlers/market_prices.rs`: replace `#[validate(authenticated)]` on `MarketPriceInput` with `#[validate(authorize(MarketPricePolicy::manage))]` (keep `user.authorize(...)` in `index` and `destroy` which don't take `MarketPriceInput`).
- `src/http/handlers/scouting_statuses.rs`: replace `#[validate(authenticated)]` on `UpdateScoutingStatus` with `#[validate(authorize(ScoutingReportPolicy::update_status))]`.
- Remove `src/http/handlers/welcome.rs` and delete `pub mod welcome;` from `src/http/handlers/mod.rs`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cargo test --test auth --test demo_seed --test weather --test fields --test prices --test scouting`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add -- src/http/handlers/ src/services/open_meteo.rs tests/auth.rs tests/demo_seed.rs tests/weather.rs tests/fields.rs tests/prices.rs tests/scouting.rs
git commit -m "feat(api): redirect demo admin to dashboard, tag weather source, and harden handler guards"
```

---

### Task 3: Sync Demo Seeder to Fawwaz's `database/data/*_sample.json`

**Files:**
- Modify: `src/actions/demo_seed.rs`
- Modify: `tests/demo_seed.rs`

**Interfaces:**
- Consumes: `fallback_weather_payload` (now tagged with `"source": "fallback"`) from Task 2, and `database/data/{fields_sample,market_prices_sample,scouting_reports_sample}.json`.
- Produces: `seed_sample_dataset(admin: &User) -> laravel::Result<SeedSummary>` and `seed_sample_dataset_from_dir(admin: &User, data_dir: &Path) -> laravel::Result<SeedSummary>` supporting both `*_sample.json` and legacy `*.json` with fallback to built-in arrays.

- [ ] **Step 1: Write/update failing tests in `tests/demo_seed.rs`**

- Update `admin_can_seed_sample_dataset_idempotently` (running against actual `database/data/`):
  - First `POST /demo/seed` creates **15 fields** (6 owned by `petani@taniscope.id`, 9 owned by `poktan2@taniscope.id`), **12 market prices**, **5 scouting reports**, and **15 weather caches** (each with `"source": "fallback"`).
  - Seeded fields contain a non-empty mix of `"sehat"`, `"waspada"`, and `"kritis"` statuses.
  - Second `POST /demo/seed` creates 0 new rows (counts remain 15 / 12 / 5 / 15).
- Add `invalid_or_dangling_scouting_sample_json_falls_back_or_skips_safely`:
  - Temp dir with valid `fields_sample.json` (1 field `id: 10`), valid `market_prices_sample.json`, and `scouting_reports_sample.json` containing an invalid `issue_type: "meteor"` → falls back cleanly without 500.
  - Temp dir with valid `fields_sample.json` (1 field `id: 10`) and `scouting_reports_sample.json` referencing `field_id: 999` (non-existent) → succeeds without FK 500 and creates 0 scouting reports.
- Keep existing `malformed_database_data_json_falls_back_to_builtin_dataset` and `invalid_enum_values_in_database_data_json_fall_back_to_builtin_dataset` passing (covering both `fields.json` and `fields_sample.json`).

- [ ] **Step 2: Run test to verify it fails**

Run: `cargo test --test demo_seed`
Expected: FAIL (currently reads `fields.json` and seeds built-in 12 fields / 8 prices / 6 scouting reports instead of Fawwaz's 15 / 12 / 5).

- [ ] **Step 3: Implement `*_sample.json` loading & mapping in `src/actions/demo_seed.rs`**

- Extend `SeedFieldRow` with `#[serde(default)] id: Option<u64>` and `#[serde(default)] user_id: Option<u64>`.
- Add `SeedScoutingRow` (`field_id: u64`, `lat: f64`, `lng: f64`, `issue_type: String`, `severity: String`, `#[serde(default)] notes: String`, `#[serde(default)] recommendation: Option<String>`, `#[serde(default)] status: Option<String>`) with `is_valid(&self) -> bool` checking valid `issue_type`, `severity`, optional `status` (`open`/`ditindaklanjuti`/`selesai`), finite lat/lng bounds, and `notes.chars().count() <= 2000`.
- Add helper `load_first_existing_json_or_fallback<T, V, F>(paths: &[PathBuf], is_valid: V, fallback: F) -> Vec<T>` that checks candidate paths in order (`fields_sample.json` then `fields.json`; `market_prices_sample.json` then `market_prices.json`; `scouting_reports_sample.json`), falling back to `fallback()` if no file exists or if the first existing file is empty, malformed, or fails `is_valid`.
- Owner mapping for `SeedFieldRow`:
  1. If `owner_email` is `Some(...)`, use existing email routing (`poktan2@taniscope.id` → `users.petani_two`, `users.admin.email` → `users.admin`, otherwise `users.petani`).
  2. Else if `user_id` is `Some(1)` → `users.petani`; `Some(_)` → `users.petani_two`.
  3. Else fallback to `idx >= 7` → `users.petani_two`, otherwise `users.petani`.
- Record a `HashMap<u64, Field>` (`sample_field_map`) inserting `row.id.unwrap_or((idx + 1) as u64) => field.clone()`.
- Weather cache seeding: attach `warning_flood_payload` (tagged `"source": "fallback"`) to index `1` (`Pematang Utara`) and `warning_wind_payload` (tagged `"source": "fallback"`) to index `9` (`Bawang Merah Sliyeg`, or `8` if `< 10` fields), and `fallback_weather_payload` to all other fields.
- Scouting seeding: resolve each `SeedScoutingRow.field_id` through `sample_field_map` (skip safely if missing), use `row.recommendation` when non-empty else `recommendation_for(&row.issue_type, &row.severity)`, default `status` to `"open"`, and preserve idempotency check on `(field_id, issue_type, pin_lat, pin_lng)`.
- Keep `recalculate_field_status(field.id)` after weather & scouting seeding.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cargo test --test demo_seed`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add -- src/actions/demo_seed.rs tests/demo_seed.rs
git commit -m "feat(seed): sync demo seeder with database/data/*_sample.json datasets"
```

---

### Task 4: Strict Inertia `.component(...)` Tests, Docs Update, & Full-Stack Verification

**Files:**
- Modify: `tests/auth.rs`, `tests/fields.rs`, `tests/dashboard.rs`, `tests/prices.rs`
- Modify: `docs/API_CONTRACT.md`
- Modify: `docs/DEPLOYMENT.md`

**Interfaces:**
- Consumes: All 6 frontend `.tsx` pages merged in `ff1e84d` (`Home.tsx`, `Login.tsx`, `Register.tsx`, `Map.tsx`, `Dashboard.tsx`, `Prices.tsx`) and Tasks 1–3 backend updates.

- [ ] **Step 1: Upgrade Inertia page assertions to strict `.component(...)` and add `/register` page render test**

- Replace `assert_eq!(page.page().component, "...")` with `.component("...")` in:
  - `tests/auth.rs`: `Login` (and add assertion for `GET /register` → `.component("Register")`).
  - `tests/fields.rs`: `Home`, `Map` (both `petani` and `admin`).
  - `tests/dashboard.rs`: `Dashboard`.
  - `tests/prices.rs`: `Prices`.

- [ ] **Step 2: Update `docs/API_CONTRACT.md` and `docs/DEPLOYMENT.md`**

- `docs/API_CONTRACT.md`:
  - Update `POST /login/demo` redirect documentation: `admin` → `/dashboard`, `petani` → `/map`.
  - Document optional `source?: "open-meteo" | "fallback"` in `WeatherCacheItem.payload_json`.
- `docs/DEPLOYMENT.md`:
  - Update reference `Dockerfile` & `docker-compose.yml` snippets to reflect `laravel-rust 0.5.0`: `rust:1.100-slim-bookworm`, `SERVER_HOST=0.0.0.0`, `SERVER_PORT=8000` (replacing `PORT=8000`), and real healthcheck `curl -fsS http://127.0.0.1:8000/up || exit 1` (noting `src/app.rs` trusts `127.0.0.1`/`localhost` + `APP_URL` and `trust_proxies(["*"])` for Cloudflare Tunnel).
  - Add a short **Checklist Migrasi & Seed Supabase (Port 5432)** section (`taniscope migrate --force` and `taniscope db:seed`) for when Fawwaz provides the live Session Pooler `DATABASE_URL`.

- [ ] **Step 3: Run full backend + frontend verification suite**

Run:
```bash
npm ci && npm run types:check && npm run check && npm run build && cargo clippy --all-targets -- -D warnings && cargo test
```
Expected: All frontend typecheck, lint/format check, and Vite build pass; `cargo clippy -- -D warnings` has 0 warnings; 100% of Rust tests pass (including strict `.component(...)` checks against Fawwaz's 6 `.tsx` pages).

- [ ] **Step 4: Run live full-stack smoke check against local PostgreSQL**

Run `cargo run -- migrate && cargo run -- db:seed`, start the compiled server briefly on local port `8000`, verify `GET /up` (`200`), `GET /` (`200` with Inertia `Home` payload + 15 Indramayu fields + 12 prices), `GET /login` (`200`), and `GET /register` (`200`), then stop the temporary server cleanly.

- [ ] **Step 5: Commit**

```bash
git add -- tests/auth.rs tests/fields.rs tests/dashboard.rs tests/prices.rs docs/API_CONTRACT.md docs/DEPLOYMENT.md
git commit -m "test(integration): enforce Inertia page components and update deploy/API docs"
```
