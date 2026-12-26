use app::models::{Field, User, WeatherCache};
use app::services::open_meteo::evaluate_weather_warnings;
use laravel::http::client;
use laravel::testing::prelude::*;
use serde_json::json;

fn sample_open_meteo_response(
    precip: [f64; 7],
    temp_max: [f64; 7],
    wind_max: [f64; 7],
) -> serde_json::Value {
    json!({
        "latitude": -6.3274,
        "longitude": 108.3215,
        "timezone": "Asia/Jakarta",
        "daily": {
            "time": [
                "2026-12-25",
                "2026-12-26",
                "2026-12-27",
                "2026-12-28",
                "2026-12-29",
                "2026-12-30",
                "2026-12-31"
            ],
            "temperature_2m_max": temp_max,
            "temperature_2m_min": [24.0, 24.0, 24.0, 24.0, 24.0, 24.0, 24.0],
            "precipitation_sum": precip,
            "wind_gusts_10m_max": wind_max
        }
    })
}

#[laravel::test]
async fn weather_endpoint_fetches_open_meteo_caches_for_6_hours_and_refreshes_after_ttl(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;
    let http = client::fake().with(
        "api.open-meteo.com/*",
        sample_open_meteo_response(
            [10.0, 5.0, 8.0, 4.0, 2.0, 3.0, 6.0],
            [31.0, 31.5, 32.0, 31.0, 30.5, 31.0, 31.5],
            [18.0, 20.0, 19.0, 17.0, 16.0, 18.0, 19.0],
        ),
    );

    let first = app
        .get(format!("/fields/{}/weather", field.id))
        .acting_as(&petani)
        .header("Accept", "application/json")
        .await;
    first.assert_ok();
    let body: serde_json::Value = first.json();
    assert_eq!(body["field_id"], field.id);
    assert_eq!(body["has_warning"], false);
    assert!(body["warning_message"].is_null());
    assert_eq!(body["payload_json"]["source"], "open-meteo");
    assert!(body["payload_json"]["daily"]["time"].is_array());
    assert!(body["fetched_at"].is_string());
    http.assert_sent_count(1);

    app.get(format!("/fields/{}/weather", field.id))
        .acting_as(&petani)
        .header("Accept", "application/json")
        .await
        .assert_ok();
    http.assert_sent_count(1);

    app.travel(7.hours());

    app.get(format!("/fields/{}/weather", field.id))
        .acting_as(&petani)
        .header("Accept", "application/json")
        .await
        .assert_ok();
    http.assert_sent_count(2);

    Ok(())
}

#[laravel::test]
async fn weather_thresholds_detect_flood_drought_and_high_wind(
    _app: Application,
) -> laravel::Result<()> {
    let flood = sample_open_meteo_response(
        [10.0, 55.0, 8.0, 4.0, 2.0, 3.0, 6.0],
        [31.0; 7],
        [20.0; 7],
    );
    let (has_warn, msg) = evaluate_weather_warnings(&flood);
    assert!(has_warn);
    assert!(msg.unwrap_or_default().contains(">50 mm/hari"));

    let drought_4_days = sample_open_meteo_response(
        [0.0, 0.2, 0.0, 0.5, 5.0, 0.0, 0.0],
        [36.0, 36.2, 35.8, 36.1, 31.0, 36.0, 36.0],
        [18.0; 7],
    );
    assert!(!evaluate_weather_warnings(&drought_4_days).0);

    let drought_5_days = sample_open_meteo_response(
        [5.0, 0.0, 0.2, 0.0, 0.5, 0.1, 4.0],
        [31.0, 36.0, 36.2, 35.8, 36.1, 35.5, 31.0],
        [18.0; 7],
    );
    let (has_warn, msg) = evaluate_weather_warnings(&drought_5_days);
    assert!(has_warn);
    assert!(msg.unwrap_or_default().contains(">35°C"));

    let wind = sample_open_meteo_response(
        [5.0; 7],
        [31.0; 7],
        [18.0, 22.0, 45.0, 19.0, 17.0, 18.0, 20.0],
    );
    let (has_warn, msg) = evaluate_weather_warnings(&wind);
    assert!(has_warn);
    assert!(msg.unwrap_or_default().contains(">40 km/jam"));

    Ok(())
}

#[laravel::test]
async fn weather_falls_back_to_stale_cache_when_open_meteo_fails(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;
    let existing = WeatherCache::factory()
        .for_(WeatherCache::field, &field)
        .create()
        .await?;

    app.travel(8.hours());

    let http = client::fake().with("api.open-meteo.com/*", client::response().status(500));

    let response = app
        .get(format!("/fields/{}/weather", field.id))
        .acting_as(&petani)
        .header("Accept", "application/json")
        .await;
    response.assert_ok();
    let body: serde_json::Value = response.json();
    assert_eq!(body["field_id"], field.id);
    assert_eq!(body["payload_json"], existing.payload_json);
    http.assert_sent_count(1);

    Ok(())
}

#[laravel::test]
async fn weather_returns_200_fallback_payload_when_open_meteo_fails_with_no_prior_cache(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;
    let http = client::fake().with("api.open-meteo.com/*", client::response().status(500));

    let response = app
        .get(format!("/fields/{}/weather", field.id))
        .acting_as(&petani)
        .header("Accept", "application/json")
        .await;
    response.assert_ok();

    let body: serde_json::Value = response.json();
    assert_eq!(body["field_id"], field.id);
    assert_eq!(body["has_warning"], false);
    assert!(body["warning_message"].is_null());
    assert_eq!(body["payload_json"]["source"], "fallback");
    assert_eq!(
        body["payload_json"]["daily"]["time"]
            .as_array()
            .map(Vec::len),
        Some(7)
    );
    http.assert_sent_count(1);

    app.assert_database_count("weather_cache", 1).await;

    Ok(())
}

#[laravel::test]
async fn weather_endpoint_enforces_auth_and_ownership(app: Application) -> laravel::Result<()> {
    let petani_a = User::factory().petani().create().await?;
    let petani_b = User::factory().petani().create().await?;
    let admin = User::factory().admin().create().await?;
    let field = Field::factory()
        .for_(Field::user, &petani_a)
        .create()
        .await?;
    let _http = client::fake().with(
        "api.open-meteo.com/*",
        sample_open_meteo_response([5.0; 7], [31.0; 7], [18.0; 7]),
    );

    app.get(format!("/fields/{}/weather", field.id))
        .header("Accept", "application/json")
        .await
        .assert_status(401);

    app.get(format!("/fields/{}/weather", field.id))
        .acting_as(&petani_b)
        .header("Accept", "application/json")
        .await
        .assert_status(403);

    app.get(format!("/fields/{}/weather", field.id))
        .acting_as(&admin)
        .header("Accept", "application/json")
        .await
        .assert_ok();

    Ok(())
}

#[laravel::test]
async fn concurrent_weather_fetches_for_uncached_field_do_not_500(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;
    let _http = client::fake().with(
        "api.open-meteo.com/*",
        sample_open_meteo_response([5.0; 7], [31.0; 7], [18.0; 7]),
    );

    let url = format!("/fields/{}/weather", field.id);
    let (res_a, res_b) = tokio::join!(
        app.get(&url)
            .acting_as(&petani)
            .header("Accept", "application/json"),
        app.get(&url)
            .acting_as(&petani)
            .header("Accept", "application/json"),
    );

    res_a.assert_ok();
    res_b.assert_ok();
    app.assert_database_count("weather_cache", 1).await;

    Ok(())
}

#[laravel::test]
async fn weather_warnings_preserve_day_alignment_on_nulls_and_reject_incomplete_daily_payload(
    app: Application,
) -> laravel::Result<()> {
    let with_null_gap = json!({
        "daily": {
            "time": ["2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"],
            "precipitation_sum": [0.0, 0.0, 0.0, null, 0.0, 0.0, 10.0],
            "temperature_2m_max": [36.0, 36.0, 36.0, 36.0, 36.0, 36.0, 31.0],
            "temperature_2m_min": [24.0, 24.0, 24.0, 24.0, 24.0, 24.0, 24.0],
            "wind_gusts_10m_max": [18.0, 18.0, 18.0, 18.0, 18.0, 18.0, 18.0]
        }
    });
    assert!(
        !evaluate_weather_warnings(&with_null_gap).0,
        "a null day must break consecutive dry-hot streak"
    );

    let petani = User::factory().petani().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;
    let _http = client::fake().with(
        "api.open-meteo.com/*",
        json!({
            "daily": {
                "time": ["2026-12-25"]
            }
        }),
    );

    let response = app
        .get(format!("/fields/{}/weather", field.id))
        .acting_as(&petani)
        .header("Accept", "application/json")
        .await;
    response.assert_ok();
    let body: serde_json::Value = response.json();
    assert_eq!(
        body["payload_json"]["daily"]["precipitation_sum"]
            .as_array()
            .map(Vec::len),
        Some(7)
    );

    Ok(())
}

#[laravel::test]
async fn weather_endpoint_supports_force_refresh_query_and_preserves_cache_on_upstream_error(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;
    let _seed_cache = laravel::model::create!(WeatherCache {
        field_id: field.id,
        payload_json: json!({
            "source": "fallback",
            "latitude": field.centroid_lat,
            "longitude": field.centroid_lng,
            "timezone": "Asia/Jakarta",
            "daily": {
                "time": ["2026-12-26"],
                "temperature_2m_max": [31.0],
                "temperature_2m_min": [24.0],
                "precipitation_sum": [5.0],
                "wind_gusts_10m_max": [18.0]
            }
        }),
        has_warning: false,
        warning_message: None::<String>,
        fetched_at: laravel::now(),
    })
    .await?;

    {
        let http = client::fake().with(
            "api.open-meteo.com/*",
            sample_open_meteo_response(
                [60.0, 5.0, 5.0, 5.0, 5.0, 5.0, 5.0],
                [31.0; 7],
                [18.0; 7],
            ),
        );

        let cached = app
            .get(format!("/fields/{}/weather", field.id))
            .acting_as(&petani)
            .header("Accept", "application/json")
            .await;
        cached.assert_ok();
        let cached_body: serde_json::Value = cached.json();
        assert_eq!(cached_body["payload_json"]["source"], "fallback");
        http.assert_sent_count(0);

        let refreshed = app
            .get(format!("/fields/{}/weather?refresh=1", field.id))
            .acting_as(&petani)
            .header("Accept", "application/json")
            .await;
        refreshed.assert_ok();
        let body: serde_json::Value = refreshed.json();
        assert_eq!(body["payload_json"]["source"], "open-meteo");
        assert_eq!(body["has_warning"], true);
        http.assert_sent_count(1);
    }

    assert_eq!(Field::find_or_fail(field.id).await?.status, "waspada");

    {
        let http = client::fake().with("api.open-meteo.com/*", client::response().status(500));
        let failed_refresh = app
            .get(format!("/fields/{}/weather?refresh=true", field.id))
            .acting_as(&petani)
            .header("Accept", "application/json")
            .await;
        failed_refresh.assert_ok();
        let body: serde_json::Value = failed_refresh.json();
        assert_eq!(body["payload_json"]["source"], "open-meteo");
        assert_eq!(body["has_warning"], true);
        http.assert_sent_count(1);
    }

    Ok(())
}

#[laravel::test]
async fn weather_warm_console_command_fetches_live_weather_and_handles_outage_gracefully(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let field_a = Field::factory().for_(Field::user, &petani).create().await?;
    let field_b = Field::factory().for_(Field::user, &petani).create().await?;

    for field in [&field_a, &field_b] {
        laravel::model::create!(WeatherCache {
            field_id: field.id,
            payload_json: json!({
                "source": "fallback",
                "latitude": field.centroid_lat,
                "longitude": field.centroid_lng,
                "timezone": "Asia/Jakarta",
                "daily": {
                    "time": ["2026-12-26"],
                    "temperature_2m_max": [31.0],
                    "temperature_2m_min": [24.0],
                    "precipitation_sum": [5.0],
                    "wind_gusts_10m_max": [18.0]
                }
            }),
            has_warning: false,
            warning_message: None::<String>,
            fetched_at: laravel::now(),
        })
        .await?;
    }

    {
        let http = client::fake().with(
            "api.open-meteo.com/*",
            sample_open_meteo_response([8.0; 7], [31.0; 7], [18.0; 7]),
        );

        app.command("weather:warm --force")
            .await
            .assert_successful()
            .assert_error_output_contains("2");
        http.assert_sent_count(2);
    }

    let caches = WeatherCache::query().get().await?;
    assert_eq!(caches.len(), 2);
    assert!(
        caches
            .iter()
            .all(|c| c.payload_json.get("source").and_then(|v| v.as_str()) == Some("open-meteo"))
    );

    {
        let _http = client::fake().with("api.open-meteo.com/*", client::response().status(500));
        app.command("weather:warm --force")
            .await
            .assert_successful()
            .assert_error_output_contains("0 open-meteo")
            .assert_error_output_contains("2 fallback");
    }

    let preserved = WeatherCache::query().get().await?;
    assert!(
        preserved
            .iter()
            .all(|c| c.payload_json.get("source").and_then(|v| v.as_str()) == Some("open-meteo"))
    );

    {
        let _http = client::fake().with(
            "api.open-meteo.com/*",
            client::sequence()
                .push(sample_open_meteo_response([9.0; 7], [31.0; 7], [18.0; 7]))
                .push(500),
        );
        app.command("weather:warm --force")
            .await
            .assert_successful()
            .assert_error_output_contains("1 open-meteo")
            .assert_error_output_contains("1 fallback");
    }

    Ok(())
}

#[laravel::test]
async fn live_weather_refresh_rolls_back_cache_when_status_recalculation_fails(
    _app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;

    let conn = laravel::db::default_connection()?;
    conn.query(
        "CREATE OR REPLACE FUNCTION fail_on_field_status_change() RETURNS trigger AS $$ \
         BEGIN RAISE EXCEPTION 'simulated field status failure'; END; $$ LANGUAGE plpgsql",
    )
    .statement()
    .await?;
    conn.query(
        "CREATE TRIGGER trg_fail_field_status BEFORE UPDATE ON fields \
         FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) \
         EXECUTE FUNCTION fail_on_field_status_change()",
    )
    .statement()
    .await?;

    let http = client::fake().with(
        "api.open-meteo.com/*",
        sample_open_meteo_response(
            [10.0, 58.0, 8.0, 4.0, 2.0, 3.0, 6.0],
            [31.0; 7],
            [18.0; 7],
        ),
    );

    let result = app::services::open_meteo::get_or_refresh_weather(&field).await;
    assert!(
        result.is_err(),
        "expected weather refresh to fail when field status recalculation fails"
    );
    http.assert_sent_count(1);

    assert!(
        WeatherCache::query()
            .filter(WeatherCache::field_id.eq(field.id))
            .first()
            .await?
            .is_none()
    );
    assert_eq!(Field::find_or_fail(field.id).await?.status, "sehat");

    Ok(())
}

#[laravel::test]
async fn open_meteo_http_fetch_runs_outside_database_transaction(
    _app: Application,
) -> laravel::Result<()> {
    use std::sync::Arc;
    use std::sync::atomic::{AtomicBool, Ordering};

    let petani = User::factory().petani().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;

    let saw_tx_during_live_http = Arc::new(AtomicBool::new(true));
    let flag_live = Arc::clone(&saw_tx_during_live_http);
    {
        let http = client::fake().with("api.open-meteo.com/*", move |_: &client::Request| {
            flag_live.store(
                laravel::db::in_transaction().unwrap_or(true),
                Ordering::SeqCst,
            );
            client::response().json(sample_open_meteo_response([8.0; 7], [31.0; 7], [18.0; 7]))
        });

        assert!(!laravel::db::in_transaction()?);
        let (_, outcome) =
            app::services::open_meteo::get_or_refresh_weather_with_outcome(&field, true).await?;
        assert_eq!(
            outcome,
            app::services::open_meteo::WeatherFetchOutcome::Live
        );
        assert!(!laravel::db::in_transaction()?);
        assert!(!saw_tx_during_live_http.load(Ordering::SeqCst));
        http.assert_sent_count(1);
    }

    let saw_tx_during_fallback_http = Arc::new(AtomicBool::new(true));
    let flag_fallback = Arc::clone(&saw_tx_during_fallback_http);
    {
        let http = client::fake().with("api.open-meteo.com/*", move |_: &client::Request| {
            flag_fallback.store(
                laravel::db::in_transaction().unwrap_or(true),
                Ordering::SeqCst,
            );
            client::response().status(500)
        });

        let (cache, outcome) =
            app::services::open_meteo::get_or_refresh_weather_with_outcome(&field, true).await?;
        assert_eq!(
            outcome,
            app::services::open_meteo::WeatherFetchOutcome::StaleFallback
        );
        assert_eq!(cache.payload_json["source"], "open-meteo");
        assert!(!laravel::db::in_transaction()?);
        assert!(!saw_tx_during_fallback_http.load(Ordering::SeqCst));
        http.assert_sent_count(1);
    }

    Ok(())
}

