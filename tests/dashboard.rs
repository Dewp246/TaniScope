use app::models::{Field, MarketPrice, ScoutingReport, User, WeatherCache};
use laravel::model::create;
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn dashboard_scopes_kpis_and_rainfall_series_by_role(
    app: Application,
) -> laravel::Result<()> {
    let petani_a = User::factory().petani().create().await?;
    let petani_b = User::factory().petani().create().await?;
    let admin = User::factory().admin().create().await?;

    let field_a = create!(Field::factory() {
        user: &petani_a,
        area_ha: 2.0,
        estimated_yield_ton: 11.0,
        farmer_price_per_kg: 6800,
        status: "kritis",
    })
    .await?;
    let field_b = create!(Field::factory() {
        user: &petani_b,
        area_ha: 3.0,
        estimated_yield_ton: 18.0,
        farmer_price_per_kg: 7200,
        status: "sehat",
    })
    .await?;

    let _open_a = create!(ScoutingReport::factory() {
        field: &field_a,
        user: &petani_a,
        status: "open",
    })
    .await?;
    let _in_progress_a = create!(ScoutingReport::factory() {
        field: &field_a,
        user: &petani_a,
        status: "ditindaklanjuti",
    })
    .await?;
    let _done_a = create!(ScoutingReport::factory() {
        field: &field_a,
        user: &petani_a,
        status: "selesai",
    })
    .await?;
    let _open_b = create!(ScoutingReport::factory() {
        field: &field_b,
        user: &petani_b,
        status: "open",
    })
    .await?;

    let _weather_a = create!(WeatherCache::factory() {
        field: &field_a,
        payload_json: json!({
            "daily": {
                "time": ["2026-12-25", "2026-12-26"],
                "precipitation_sum": [10.0, 20.0]
            }
        }),
    })
    .await?;
    let _weather_b = create!(WeatherCache::factory() {
        field: &field_b,
        payload_json: json!({
            "daily": {
                "time": ["2026-12-25", "2026-12-26"],
                "precipitation_sum": [30.0, 40.0]
            }
        }),
    })
    .await?;
    let _price = MarketPrice::factory().create().await?;

    let dash_petani = app
        .get("/dashboard")
        .acting_as(&petani_a)
        .await
        .assert_ok()
        .assert_inertia();
    assert_eq!(dash_petani.page().component, "Dashboard");
    dash_petani
        .equals("kpi.total_fields", 1)
        .equals("kpi.total_area_ha", 2.0)
        .equals("kpi.critical_fields_count", 1)
        .equals("kpi.healthy_fields_count", 0)
        .equals("kpi.total_estimated_yield_ton", 11.0)
        .equals("kpi.avg_farmer_price_per_kg", 6800)
        .equals("kpi.open_scouting_count", 2)
        .equals("rainfall_series.0.date", "2026-12-25")
        .equals("rainfall_series.0.precipitation_mm", 10.0)
        .equals("rainfall_series.1.precipitation_mm", 20.0);

    let dash_admin = app
        .get("/dashboard")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia();
    dash_admin
        .equals("kpi.total_fields", 2)
        .equals("kpi.total_area_ha", 5.0)
        .equals("kpi.critical_fields_count", 1)
        .equals("kpi.healthy_fields_count", 1)
        .equals("kpi.total_estimated_yield_ton", 29.0)
        .equals("kpi.avg_farmer_price_per_kg", 7000)
        .equals("kpi.open_scouting_count", 3)
        .equals("rainfall_series.0.precipitation_mm", 20.0)
        .equals("rainfall_series.1.precipitation_mm", 30.0);

    Ok(())
}

#[laravel::test]
async fn dashboard_handles_unpriced_fields_and_empty_weather_cache(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;

    let _unpriced = create!(Field::factory() {
        user: &petani,
        farmer_price_per_kg: 0,
    })
    .await?;

    let dash_all_zero = app
        .get("/dashboard")
        .acting_as(&petani)
        .await
        .assert_ok()
        .assert_inertia();
    dash_all_zero
        .equals("kpi.avg_farmer_price_per_kg", 0)
        .has_count("rainfall_series", 0);

    let _priced = create!(Field::factory() {
        user: &petani,
        farmer_price_per_kg: 7000,
    })
    .await?;

    let dash_mixed = app
        .get("/dashboard")
        .acting_as(&petani)
        .await
        .assert_ok()
        .assert_inertia();
    dash_mixed
        .equals("kpi.avg_farmer_price_per_kg", 7000)
        .has_count("rainfall_series", 0);

    Ok(())
}
