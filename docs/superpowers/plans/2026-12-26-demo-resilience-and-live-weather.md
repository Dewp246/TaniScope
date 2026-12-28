# Demo-Day Resilience, Live Weather Refresh, & Public Endpoint Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add clean demo reset (HTTP `{ reset: true }` + CLI `demo:reset --force`), on-demand/pre-warm live Open-Meteo weather refresh (`?refresh=1` + CLI `weather:warm`), public/demo route rate limiting (`Throttle`), close 2 deferred minor tests, and update API/deployment documentation.

**Architecture:** All changes remain strictly within Abil's backend/tests area and shared docs (`docs/API_CONTRACT.md`, `docs/DEPLOYMENT.md`), with zero new database migrations and full backward compatibility with Fawwaz's existing UI (`Dashboard.tsx`, `Map.tsx`, `Prices.tsx`). Demo reset reuses `seed_sample_dataset_from_dir` after clearing `fields` (cascading `scouting_reports` & `weather_cache`) and `market_prices` while preserving `users`/`sessions`; live weather refresh adds `force_refresh: bool` to `open_meteo.rs`; rate limiting uses Laravel Rust `0.5.0`'s native `Throttle` middleware in `src/routes/web.rs`.

**Tech Stack:** Laravel Rust `0.5.0` (Tokio + Axum + Clap commands + `Throttle`), PostgreSQL 16 (Supabase Session Pooler port `5432` compatible), Open-Meteo API.

**Spec:** [docs/superpowers/specs/2026-12-26-demo-resilience-and-live-weather-design.md](../specs/2026-12-26-demo-resilience-and-live-weather-design.md)

## Global Constraints

- Stay strictly within Abil's folder ownership (`src/`, `tests/`, and shared `docs/`); do NOT modify `Dockerfile`, `docker-compose.yml`, `resources/js/`, or `resources/css/`.
- Zero new database migrations and zero breaking changes to existing HTTP/Inertia contracts (`POST /demo/seed` with no body or `{}` stays additive; `GET /fields/{field}/weather` without `?refresh` keeps 6-hour TTL caching).
- `demo:reset` and `POST /demo/seed` `{ "reset": true }` MUST NOT delete `users` or `sessions`.
- Never commit `.env` or `.env.testing`; never push to `main`.
- Final gate must pass: `cargo clippy --all-targets -- -D warnings && cargo test && npm run types:check && npm run build`.

## Review Focus

1. **Backward-compatible `POST /demo/seed` body handling (`empty`, `{}`, `{"reset": ""}`, `{"reset": false}`, `{"reset": true}`):** Empty body and `{}` (sent by `Dashboard.tsx`) must succeed additively without `400`/`422`; only `{"reset": true}` wipes and re-seeds `fields`/`market_prices` while keeping `users` & active admin session intact (pinned in Task 1).
2. **Unauthorized `POST /demo/seed` `{ "reset": true }` (`petani` or `DEMO_ENABLED=false`):** Must return `403` and MUST NOT delete any existing `fields` or `market_prices` rows (pinned in Task 1).
3. **`GET /fields/{id}/weather?refresh=1` when Open-Meteo fails on an already-cached field:** Must return `200 OK` with the existing cached payload preserved, never overwriting good cache with synthetic fallback or returning `500` (pinned in Task 2).
4. **`taniscope weather:warm --force` under partial/full Open-Meteo outage:** Must finish all fields cleanly with exit code `0`, preserve stale/fallback cache, and report accurate `live` vs `fallback` counts (pinned in Task 2).
5. **Rate limiting (`Throttle`) on public/demo routes:** `POST /demo/seed` (`5/min`) and `POST /register` (`10/min`) must return `429 Too Many Requests` when exceeded, while `POST /login/demo` (`20/min`) stays generous for live judging (pinned in Task 3).

---

### Task 1: Clean Demo Reset (`POST /demo/seed` `{ reset: true }` + CLI `taniscope demo:reset`)

**Files:**
- Modify: `src/actions/demo_seed.rs`
- Modify: `src/http/handlers/demo_seeds.rs`
- Create: `src/console/demo_reset.rs`
- Modify: `src/console/mod.rs`
- Modify: `tests/demo_seed.rs`

**Interfaces:**
- Produces:
  - `pub async fn reset_and_seed_sample_dataset(admin: &User) -> laravel::Result<SeedSummary>` in `src/actions/demo_seed.rs`
  - `pub async fn reset_and_seed_sample_dataset_from_dir(admin: &User, data_dir: &Path) -> laravel::Result<SeedSummary>` in `src/actions/demo_seed.rs`
  - CLI command `demo:reset [--force]` in `src/console/demo_reset.rs`
  - `POST /demo/seed` accepting optional JSON `{ "reset": bool }` (defaults to `false`)

- [ ] **Step 1: Write failing tests in `tests/demo_seed.rs`**

Add/update tests in `tests/demo_seed.rs`:
- Update `invalid_or_dangling_scouting_sample_json_falls_back_or_skips_safely` (closes deferred minor #1): assert `summary_invalid.scouting_reports_created == 1` and the saved `ScoutingReport`'s `issue_type != "meteor"`.
- Add `demo_seed_with_reset_true_wipes_dirty_data_and_preserves_users`:
  - Seed once via `POST /demo/seed` with empty body `{}`.
  - Create an extra custom `Field` ("Lahan Uji Kotor") and extra `MarketPrice` ("Pasar Kotor"), and update an existing scouting report's status to `"selesai"`.
  - Verify non-admin `petani` posting `POST /demo/seed` with `{ "reset": true }` returns `403` and leaves "Lahan Uji Kotor" intact.
  - Admin posts `POST /demo/seed` with `{ "reset": true }` → redirect; assert `"Lahan Uji Kotor"` and `"Pasar Kotor"` are gone, counts are exact (`fields: 15`, `scouting_reports: 5`, `weather_cache: 15`, `market_prices: 12`), and existing `users` (including `admin` & `petani@taniscope.id`) are still present.
- Add `demo_reset_console_command_resets_dataset_cleanly`:
  - Seed, add an extra custom `Field` ("Lahan CLI Kotor"), run `app.command("demo:reset --force").await.assert_successful()`.
  - Assert `"Lahan CLI Kotor"` is gone and exact counts (`fields: 15`, `scouting_reports: 5`, `weather_cache: 15`, `market_prices: 12`) are restored.

- [ ] **Step 2: Run test to verify it fails**

Run: `cargo test --test demo_seed`
Expected: FAIL (`POST /demo/seed` ignores `{ "reset": true }` so dirty field remains; `demo:reset` command does not exist).

- [ ] **Step 3: Implement reset actions, optional `{ reset }` handler input, and `demo:reset` CLI command**

- In `src/actions/demo_seed.rs`:
  - Implement `reset_and_seed_sample_dataset(admin: &User)` delegating to `reset_and_seed_sample_dataset_from_dir(admin, Path::new("database/data"))`.
  - Implement `reset_and_seed_sample_dataset_from_dir(admin: &User, data_dir: &Path)`: delete all rows from `Field::query().delete().await?` (DB foreign-key `ON DELETE CASCADE` clears `scouting_reports` and `weather_cache`) and `MarketPrice::query().delete().await?`, then return `seed_sample_dataset_from_dir(admin, data_dir).await`.
- In `src/http/handlers/demo_seeds.rs`:
  - Check `if !config.demo_enabled || !user.is_admin() { return Err(laravel::abort(403)); }` FIRST (before parsing/acting on body so unauthorized callers never trigger destructive work or `422`).
  - Define `#[derive(Default, serde::Deserialize)] struct DemoSeedPayload { #[serde(default)] reset: Option<bool> }` and parse optional JSON body safely (if body is empty or `{}` or `{"reset": null}`, `reset` defaults to `false`; if `reset == Some(true)`, call `reset_and_seed_sample_dataset(&user).await?` with flash `"Data sampel demo TaniScope berhasil direset dan dimuat ulang."`, else call `seed_sample_dataset(&user).await?` with existing flash).
- Create `src/console/demo_reset.rs`:
  - Define `#[command("demo:reset")]` taking `#[arg(long)] force: bool` and `console: &mut Console`, returning `laravel::Result<u8>`.
  - Call `if !console.confirm_to_proceed(force).await? { return Ok(1); }`.
  - Call `let users = seed_demo_users().await?; let summary = reset_and_seed_sample_dataset(&users.admin).await?;`, log summary via `console.info(...)`, and return `Ok(0)`.
- In `src/console/mod.rs`: register `mod demo_reset;`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cargo test --test demo_seed`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add -- src/actions/demo_seed.rs src/http/handlers/demo_seeds.rs src/console/demo_reset.rs src/console/mod.rs tests/demo_seed.rs
git commit -m "feat(demo): add clean demo reset via POST /demo/seed {reset:true} and demo:reset CLI"
```

---

### Task 2: Live Open-Meteo Refresh (`?refresh=1`) & CLI `taniscope weather:warm`

**Files:**
- Modify: `src/services/open_meteo.rs`
- Modify: `src/http/handlers/field_weather.rs`
- Create: `src/console/weather_warm.rs`
- Modify: `src/console/mod.rs`
- Modify: `tests/weather.rs`

**Interfaces:**
- Produces:
  - `pub async fn get_or_refresh_weather_with_options(field: &Field, force_refresh: bool) -> laravel::Result<WeatherCache>` in `src/services/open_meteo.rs`
  - `GET /fields/{field}/weather?refresh=1` (also accepts `refresh=true`)
  - CLI command `weather:warm [--force]` in `src/console/weather_warm.rs`

- [ ] **Step 1: Write failing tests in `tests/weather.rs`**

Add 2 tests to `tests/weather.rs`:
- `weather_endpoint_supports_force_refresh_query_and_preserves_cache_on_upstream_error`:
  - Create `petani`, `field`, and a fresh `WeatherCache` (fetched now, `"source": "fallback"`).
  - Fake Open-Meteo returning a live forecast (`precipitation_sum: [60.0, 5.0, ...]`, triggering flood warning).
  - `GET /fields/{id}/weather` (without `?refresh`) returns cached fallback without hitting Open-Meteo (`http.assert_sent_count(0)`).
  - `GET /fields/{id}/weather?refresh=1` hits Open-Meteo (`http.assert_sent_count(1)`), returns `200`, `payload_json.source == "open-meteo"`, `has_warning == true`, and updates `field.status` to `"waspada"`.
  - Swap fake to Open-Meteo `500`, call `GET /fields/{id}/weather?refresh=true` → returns `200` and preserves the prior `"open-meteo"` cached payload (does NOT overwrite with synthetic fallback).
- `weather_warm_console_command_fetches_live_weather_and_handles_outage_gracefully`:
  - Create 2 fields with fresh `"fallback"` caches.
  - Fake Open-Meteo returning valid live response; run `app.command("weather:warm --force").await.assert_successful()`.
  - Assert both `WeatherCache` rows now have `payload_json["source"] == "open-meteo"`.
  - Swap fake to `500`, run `app.command("weather:warm --force").await.assert_successful()` → still exits `0` and preserves cached rows without error.

- [ ] **Step 2: Run test to verify it fails**

Run: `cargo test --test weather`
Expected: FAIL (`?refresh=1` still serves 6-hour cache with 0 HTTP requests; `weather:warm` command does not exist).

- [ ] **Step 3: Implement `get_or_refresh_weather_with_options`, `?refresh` query parsing, and `weather:warm` CLI**

- In `src/services/open_meteo.rs`:
  - Implement `pub async fn get_or_refresh_weather_with_options(field: &Field, force_refresh: bool) -> laravel::Result<WeatherCache>`: only return early on TTL cache hit when `!force_refresh`.
  - Keep `pub async fn get_or_refresh_weather(field: &Field) -> laravel::Result<WeatherCache>` calling `get_or_refresh_weather_with_options(field, false).await`.
- In `src/http/handlers/field_weather.rs`:
  - Define `#[laravel::query] pub struct WeatherQuery { #[serde(default)] pub refresh: Option<String> }`.
  - Parse `force_refresh` as `matches!(query.refresh.as_deref().map(str::trim).map(str::to_ascii_lowercase).as_deref(), Some("1" | "true" | "yes"))`.
  - Call `get_or_refresh_weather_with_options(&field, force_refresh).await?`.
- Create `src/console/weather_warm.rs`:
  - Define `#[command("weather:warm")]` taking `#[arg(long)] force: bool` and `console: &mut Console`, returning `laravel::Result<()>`.
  - Fetch all `Field` rows ordered by `Field::id.asc()`, iterate sequentially calling `get_or_refresh_weather_with_options(&field, force).await`, count `live` (`payload_json["source"] == "open-meteo"`) vs `fallback` (logging any per-field error with `console.warn(...)` and continuing), and print summary with `console.info(...)`.
- In `src/console/mod.rs`: register `mod weather_warm;`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cargo test --test weather`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```bash
git add -- src/services/open_meteo.rs src/http/handlers/field_weather.rs src/console/weather_warm.rs src/console/mod.rs tests/weather.rs
git commit -m "feat(weather): add ?refresh=1 live fetch option and weather:warm CLI command"
```

---

### Task 3: Route Rate Limiting (`Throttle`), Deferred Minor Test, Docs Update, & Full Verification

**Files:**
- Modify: `src/routes/web.rs`
- Modify: `tests/prices.rs`
- Modify: `tests/production_readiness.rs`
- Modify: `docs/API_CONTRACT.md`
- Modify: `docs/DEPLOYMENT.md`

**Interfaces:**
- Modifies: `src/routes/web.rs` attaches `Throttle::per_minute(10)` on `POST /register`, `Throttle::per_minute(20)` on `POST /login/demo`, and `Throttle::per_minute(5)` on `POST /demo/seed`.

- [ ] **Step 1: Write failing tests in `tests/production_readiness.rs` and `tests/prices.rs`**

- In `tests/prices.rs` (`petani_is_forbidden_from_prices_management`, closes deferred minor #2): add `app.put(format!("/prices/{}", price.id)).acting_as(&petani).json(json!({ "commodity": "Invalid", "market_price": -5 })).await.assert_status(403);`.
- In `tests/production_readiness.rs`: add `public_and_demo_endpoints_enforce_rate_limits`:
  - Create `admin`, send 5 requests to `POST /demo/seed` (all redirect `302`), then 6th request returns `429`.
  - Send 10 invalid `POST /register` requests (all `422`), then 11th request returns `429`.

- [ ] **Step 2: Run tests to verify `public_and_demo_endpoints_enforce_rate_limits` fails**

Run: `cargo test --test production_readiness --test prices`
Expected: `public_and_demo_endpoints_enforce_rate_limits` FAILS (6th `POST /demo/seed` returns `302` instead of `429`).

- [ ] **Step 3: Add `Throttle` middleware in `src/routes/web.rs` and update `docs/API_CONTRACT.md` & `docs/DEPLOYMENT.md`**

- In `src/routes/web.rs`: import `laravel::http::middleware::Throttle;` and attach:
  - `route.post("/login/demo", demo_sessions::store).middleware(Throttle::per_minute(20));`
  - `route.post("/register", registrations::store).middleware(Throttle::per_minute(10));`
  - `route.post("/demo/seed", demo_seeds::store).middleware(Throttle::per_minute(5));`
- In `docs/API_CONTRACT.md`:
  - Document optional query `?refresh=1` on `GET /fields/{id}/weather`.
  - Document optional body `{ "reset": true }` on `POST /demo/seed` and note rate limits (`10/m` register, `20/m` demo login, `5/m` demo seed).
- In `docs/DEPLOYMENT.md`:
  - Add `demo:reset --force` and `weather:warm --force` commands to Section 6/7 pre-demo runbook.

- [ ] **Step 4: Run full verification suite**

Run:
```bash
cargo clippy --all-targets -- -D warnings && cargo test && npm run types:check && npm run build
```
Expected: `clippy` 0 warnings, 100% of `cargo test` passing, `types:check` & `npm run build` exit 0.

- [ ] **Step 5: Commit**

```bash
git add -- src/routes/web.rs tests/prices.rs tests/production_readiness.rs docs/API_CONTRACT.md docs/DEPLOYMENT.md
git commit -m "feat(security): throttle public/demo routes, close minor tests, and update docs"
```
