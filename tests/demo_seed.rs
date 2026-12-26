use app::actions::demo_seed::seed_sample_dataset_from_dir;
use app::models::{Field, MarketPrice, ScoutingReport, User, WeatherCache};
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn admin_can_seed_sample_dataset_idempotently(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;

    app.post("/demo/seed")
        .acting_as(&admin)
        .await
        .assert_redirect();

    let petani = User::query()
        .filter(User::email.eq("petani@taniscope.id"))
        .first_or_fail()
        .await?;
    let petani_two = User::query()
        .filter(User::email.eq("poktan2@taniscope.id"))
        .first_or_fail()
        .await?;
    let demo_admin = User::query()
        .filter(User::email.eq("admin@taniscope.id"))
        .first_or_fail()
        .await?;

    assert_eq!(petani.role, "petani");
    assert_eq!(petani_two.role, "petani");
    assert_eq!(demo_admin.role, "admin");

    let petani_fields = Field::query()
        .filter(Field::user_id.eq(petani.id))
        .get()
        .await?;
    let petani_two_fields = Field::query()
        .filter(Field::user_id.eq(petani_two.id))
        .get()
        .await?;
    assert_eq!(petani_fields.len(), 6);
    assert_eq!(petani_two_fields.len(), 9);

    let all_fields = Field::query().get().await?;
    assert!(all_fields.iter().any(|f| f.status == "sehat"));
    assert!(all_fields.iter().any(|f| f.status == "waspada"));
    assert!(all_fields.iter().any(|f| f.status == "kritis"));

    let reports = ScoutingReport::query().get().await?;
    assert_eq!(reports.len(), 5);

    let caches = WeatherCache::query().get().await?;
    assert_eq!(caches.len(), 15);
    assert!(caches.iter().filter(|c| c.has_warning).count() >= 2);
    assert!(
        caches
            .iter()
            .all(|c| c.payload_json.get("source").and_then(|v| v.as_str()) == Some("fallback"))
    );

    let prices = MarketPrice::query().get().await?;
    assert_eq!(prices.len(), 12);
    assert!(prices.iter().any(|p| p.stock_status == "surplus"));
    assert!(prices.iter().any(|p| p.stock_status == "aman"));
    assert!(prices.iter().any(|p| p.stock_status == "defisit"));
    assert!(prices.iter().any(|p| p.market_price > p.het_price));

    app.post("/demo/seed")
        .acting_as(&admin)
        .await
        .assert_redirect();

    app.assert_database_count("fields", 15).await;
    app.assert_database_count("scouting_reports", 5).await;
    app.assert_database_count("weather_cache", 15).await;
    app.assert_database_count("market_prices", 12).await;

    Ok(())
}

#[laravel::test]
async fn malformed_database_data_json_falls_back_to_builtin_dataset(
    _app: Application,
) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let temp_dir = std::env::temp_dir().join(format!("taniscope-seed-test-{}", admin.id));
    std::fs::create_dir_all(&temp_dir)?;
    std::fs::write(temp_dir.join("fields.json"), "{ invalid json")?;
    std::fs::write(temp_dir.join("market_prices.json"), "not-an-array")?;

    let summary = seed_sample_dataset_from_dir(&admin, &temp_dir).await?;
    let _ = std::fs::remove_dir_all(&temp_dir);

    assert_eq!(summary.fields_created, 12);
    assert_eq!(summary.market_prices_created, 8);
    assert_eq!(Field::query().get().await?.len(), 12);

    Ok(())
}

#[laravel::test]
async fn demo_seed_enforces_admin_role(app: Application) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;

    app.post("/demo/seed")
        .acting_as(&petani)
        .await
        .assert_status(403);

    Ok(())
}

#[tokio::test]
async fn demo_seed_returns_403_when_demo_disabled() -> laravel::Result<()> {
    let app = app::testing::configure()
        .with_env("DEMO_ENABLED", "false")
        .create();
    let admin = app
        .scope(async || User::factory().admin().create().await)
        .await?;

    app.post("/demo/seed")
        .acting_as(&admin)
        .await
        .assert_status(403);

    Ok(())
}

#[laravel::test]
async fn end_to_end_demo_role_switch_flow(app: Application) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    app.post("/demo/seed")
        .acting_as(&admin)
        .await
        .assert_redirect();

    let petani = User::query()
        .filter(User::email.eq("petani@taniscope.id"))
        .first_or_fail()
        .await?;
    let demo_admin = User::query()
        .filter(User::email.eq("admin@taniscope.id"))
        .first_or_fail()
        .await?;

    app.get("/map")
        .acting_as(&petani)
        .await
        .assert_ok()
        .assert_inertia()
        .has_count("fields", 6);

    app.post("/login/demo")
        .acting_as(&petani)
        .json(json!({ "role": "admin" }))
        .await
        .assert_redirect_to("/dashboard");

    app.get("/map")
        .acting_as(&demo_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .has_count("fields", 15);

    app.get("/dashboard")
        .acting_as(&demo_admin)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("kpi.total_fields", 15);

    Ok(())
}

#[laravel::test]
async fn invalid_enum_values_in_database_data_json_fall_back_to_builtin_dataset(
    _app: Application,
) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let temp_dir = std::env::temp_dir().join(format!("taniscope-seed-enum-{}", admin.id));
    std::fs::create_dir_all(&temp_dir)?;
    std::fs::write(
        temp_dir.join("fields.json"),
        json!([{
            "name": "Blok Typo",
            "region": "Indramayu",
            "commodity": "padi",
            "planting_date": "2026-10-15",
            "estimated_harvest_date": "2027-01-20",
            "area_ha": 1.5,
            "estimated_yield_ton": 8.0,
            "farmer_price_per_kg": 6800,
            "geojson": {
                "type": "Polygon",
                "coordinates": [[[108.32, -6.32], [108.33, -6.32], [108.33, -6.33], [108.32, -6.32]]]
            },
            "centroid_lat": -6.325,
            "centroid_lng": 108.325
        }])
        .to_string(),
    )?;
    std::fs::write(
        temp_dir.join("market_prices.json"),
        json!([{
            "commodity": "Padi",
            "region": "Indramayu",
            "avg_farmer_price": 6800,
            "market_price": 12000,
            "het_price": 12500,
            "stock_status": "langka"
        }])
        .to_string(),
    )?;

    let summary = seed_sample_dataset_from_dir(&admin, &temp_dir).await?;
    let _ = std::fs::remove_dir_all(&temp_dir);

    assert_eq!(summary.fields_created, 12);
    assert_eq!(summary.market_prices_created, 8);

    Ok(())
}

#[laravel::test]
async fn invalid_or_dangling_scouting_sample_json_falls_back_or_skips_safely(
    _app: Application,
) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;
    let valid_field = json!([{
        "id": 10,
        "user_id": 1,
        "name": "Sawah Uji Scouting",
        "region": "Lohbener, Indramayu",
        "commodity": "Padi",
        "planting_date": "2026-10-15",
        "estimated_harvest_date": "2027-01-20",
        "area_ha": 1.5,
        "estimated_yield_ton": 7.5,
        "farmer_price_per_kg": 6500,
        "geojson": {
            "type": "Polygon",
            "coordinates": [[[108.32, -6.32], [108.33, -6.32], [108.33, -6.33], [108.32, -6.32]]]
        },
        "centroid_lat": -6.325,
        "centroid_lng": 108.325
    }]);
    let valid_price = json!([{
        "commodity": "Padi",
        "region": "Lohbener, Indramayu",
        "avg_farmer_price": 6500,
        "market_price": 7300,
        "het_price": 0,
        "stock_status": "surplus"
    }]);

    // Case 1: invalid enum in scouting_reports_sample.json falls back cleanly without 500
    let temp_invalid = std::env::temp_dir().join(format!("taniscope-scouting-invalid-{}", admin.id));
    std::fs::create_dir_all(&temp_invalid)?;
    std::fs::write(temp_invalid.join("fields_sample.json"), valid_field.to_string())?;
    std::fs::write(
        temp_invalid.join("market_prices_sample.json"),
        valid_price.to_string(),
    )?;
    std::fs::write(
        temp_invalid.join("scouting_reports_sample.json"),
        json!([{
            "field_id": 10,
            "lat": -6.325,
            "lng": 108.325,
            "issue_type": "meteor",
            "severity": "tinggi",
            "notes": "Enum tidak valid",
            "status": "open"
        }])
        .to_string(),
    )?;

    let summary_invalid = seed_sample_dataset_from_dir(&admin, &temp_invalid).await?;
    let _ = std::fs::remove_dir_all(&temp_invalid);
    assert_eq!(summary_invalid.fields_created, 1);
    assert_eq!(summary_invalid.market_prices_created, 1);

    // Case 2: valid enum but dangling field_id skips cleanly without FK error
    let temp_dangling =
        std::env::temp_dir().join(format!("taniscope-scouting-dangling-{}", admin.id));
    std::fs::create_dir_all(&temp_dangling)?;
    std::fs::write(temp_dangling.join("fields_sample.json"), valid_field.to_string())?;
    std::fs::write(
        temp_dangling.join("market_prices_sample.json"),
        valid_price.to_string(),
    )?;
    std::fs::write(
        temp_dangling.join("scouting_reports_sample.json"),
        json!([{
            "field_id": 999,
            "lat": -6.325,
            "lng": 108.325,
            "issue_type": "hama",
            "severity": "sedang",
            "notes": "Field tidak ditemukan",
            "status": "open"
        }])
        .to_string(),
    )?;

    let summary_dangling = seed_sample_dataset_from_dir(&admin, &temp_dangling).await?;
    let _ = std::fs::remove_dir_all(&temp_dangling);
    assert_eq!(summary_dangling.scouting_reports_created, 0);

    Ok(())
}
