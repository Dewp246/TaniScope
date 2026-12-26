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
