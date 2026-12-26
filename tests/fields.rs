use app::models::{Field, MarketPrice, ScoutingReport, User, WeatherCache};
use laravel::testing::prelude::*;
use serde_json::json;

fn valid_polygon(lng_offset: f64) -> serde_json::Value {
    json!({
        "type": "Polygon",
        "coordinates": [[
            [108.32012345 + lng_offset, -6.32641234],
            [108.32281234 + lng_offset, -6.32621234],
            [108.32301234 + lng_offset, -6.32851234],
            [108.32021234 + lng_offset, -6.32861234],
            [108.32012345 + lng_offset, -6.32641234]
        ]]
    })
}

#[laravel::test]
async fn home_page_renders_public_fields_and_market_prices_for_guests(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let _field = Field::factory().for_(Field::user, &petani).create().await?;
    let _price = MarketPrice::factory().create().await?;

    let home = app.get("/").await.assert_ok().assert_inertia();
    home.component("Home")
        .has_count("fields", 1)
        .has_count("market_prices", 1);

    Ok(())
}

#[laravel::test]
async fn map_page_scopes_fields_by_role_and_omits_preloaded_weather_map(
    app: Application,
) -> laravel::Result<()> {
    let petani_a = User::factory().petani().create().await?;
    let petani_b = User::factory().petani().create().await?;
    let admin = User::factory().admin().create().await?;

    let field_a = Field::factory()
        .for_(Field::user, &petani_a)
        .create()
        .await?;
    let field_b = Field::factory()
        .for_(Field::user, &petani_b)
        .create()
        .await?;
    let _report_a = ScoutingReport::factory()
        .for_(ScoutingReport::field, &field_a)
        .for_(ScoutingReport::user, &petani_a)
        .create()
        .await?;
    let _report_b = ScoutingReport::factory()
        .for_(ScoutingReport::field, &field_b)
        .for_(ScoutingReport::user, &petani_b)
        .create()
        .await?;
    let _price = MarketPrice::factory().create().await?;

    app.get("/map").await.assert_redirect_to("/login");

    let map_petani = app
        .get("/map")
        .acting_as(&petani_a)
        .await
        .assert_ok()
        .assert_inertia();
    map_petani
        .component("Map")
        .has_count("fields", 1)
        .has_count("scouting_reports", 1)
        .has_count("market_prices", 1)
        .missing("weather_map");

    let map_admin = app
        .get("/map")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia();
    map_admin
        .component("Map")
        .has_count("fields", 2)
        .has_count("scouting_reports", 2)
        .missing("weather_map");

    Ok(())
}

#[laravel::test]
async fn petani_can_create_field_and_geojson_coordinates_are_rounded_to_5_decimals(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;

    app.post("/fields")
        .acting_as(&petani)
        .json(json!({
            "name": "Blok Sawah Melati A1",
            "region": "Kec. Jatibarang, Indramayu",
            "commodity": "Padi",
            "planting_date": "2026-10-15",
            "estimated_harvest_date": "2027-01-20",
            "area_ha": 2.45,
            "estimated_yield_ton": 13.48,
            "farmer_price_per_kg": 6800,
            "geojson": valid_polygon(0.0),
            "centroid_lat": -6.32741234,
            "centroid_lng": 108.32151234
        }))
        .await
        .assert_redirect_to("/map");

    let saved = Field::query()
        .filter(Field::name.eq("Blok Sawah Melati A1"))
        .first_or_fail()
        .await?;

    assert_eq!(saved.user_id, petani.id);
    assert_eq!(saved.status, "sehat");
    assert_eq!(saved.geojson["coordinates"][0][0][0], json!(108.32012));
    assert_eq!(saved.geojson["coordinates"][0][0][1], json!(-6.32641));

    Ok(())
}

#[laravel::test]
async fn invalid_or_non_closed_geojson_is_rejected_with_422(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;

    let invalid_payloads = [
        json!({ "type": "Point", "coordinates": [108.3, -6.3] }),
        json!({ "type": "Polygon", "coordinates": [[[108.3, -6.3], [108.4, -6.3], [108.3, -6.3]]] }),
        json!({
            "type": "Polygon",
            "coordinates": [[[108.32, -6.32], [108.33, -6.32], [108.33, -6.33], [108.32, -6.33]]]
        }),
        json!({
            "type": "Polygon",
            "coordinates": [[[108.32, -95.0], [108.33, -6.32], [108.33, -6.33], [108.32, -95.0]]]
        }),
    ];

    for bad_geojson in invalid_payloads {
        app.post("/fields")
            .acting_as(&petani)
            .json(json!({
                "name": "Blok Invalid",
                "region": "Indramayu",
                "commodity": "Padi",
                "planting_date": "2026-10-15",
                "estimated_harvest_date": "2027-01-20",
                "area_ha": 1.5,
                "estimated_yield_ton": 8.25,
                "farmer_price_per_kg": 6800,
                "geojson": bad_geojson,
                "centroid_lat": -6.3274,
                "centroid_lng": 108.3215
            }))
            .await
            .assert_status(422);
    }

    app.assert_database_count("fields", 0).await;

    Ok(())
}

#[laravel::test]
async fn put_fields_supports_partial_metadata_update_and_invalidates_weather_cache_on_centroid_move(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;
    let weather = WeatherCache::factory()
        .for_(WeatherCache::field, &field)
        .create()
        .await?;

    app.put(format!("/fields/{}", field.id))
        .acting_as(&petani)
        .json(json!({
            "farmer_price_per_kg": 7200
        }))
        .await
        .assert_redirect_to("/map");

    let updated = Field::find_or_fail(field.id).await?;
    assert_eq!(updated.farmer_price_per_kg, 7200);
    app.assert_model_exists(&weather).await;

    app.put(format!("/fields/{}", field.id))
        .acting_as(&petani)
        .json(json!({
            "geojson": valid_polygon(0.1),
            "centroid_lat": -6.4274,
            "centroid_lng": 108.4215
        }))
        .await
        .assert_redirect_to("/map");

    app.assert_model_missing(&weather).await;

    Ok(())
}

#[laravel::test]
async fn field_update_and_delete_enforce_ownership_and_admin_status_override(
    app: Application,
) -> laravel::Result<()> {
    let petani_a = User::factory().petani().create().await?;
    let petani_b = User::factory().petani().create().await?;
    let admin = User::factory().admin().create().await?;
    let field = Field::factory()
        .for_(Field::user, &petani_a)
        .create()
        .await?;

    app.put(format!("/fields/{}", field.id))
        .acting_as(&petani_b)
        .json(json!({ "name": "Hacked" }))
        .await
        .assert_status(403);

    app.delete(format!("/fields/{}", field.id))
        .acting_as(&petani_b)
        .await
        .assert_status(403);

    app.put(format!("/fields/{}", field.id))
        .acting_as(&petani_a)
        .json(json!({ "status": "kritis" }))
        .await
        .assert_status(403);

    app.put(format!("/fields/{}", field.id))
        .acting_as(&admin)
        .json(json!({ "status": "waspada" }))
        .await
        .assert_redirect_to("/map");

    let refreshed = Field::find_or_fail(field.id).await?;
    assert_eq!(refreshed.status, "waspada");

    app.delete(format!("/fields/{}", field.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/map");

    app.assert_model_missing(&field).await;

    Ok(())
}

#[laravel::test]
async fn flash_success_is_delivered_in_props_flash_after_redirect(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;

    let post_resp = app
        .post("/fields")
        .acting_as(&petani)
        .json(json!({
            "name": "Blok Flash Test",
            "region": "Indramayu",
            "commodity": "Padi",
            "planting_date": "2026-10-15",
            "estimated_harvest_date": "2027-01-20",
            "area_ha": 1.5,
            "estimated_yield_ton": 8.25,
            "farmer_price_per_kg": 6800,
            "geojson": valid_polygon(0.0),
            "centroid_lat": -6.3274,
            "centroid_lng": 108.3215
        }))
        .await;
    post_resp.assert_redirect_to("/map");

    let map_page = app
        .get("/map")
        .acting_as(&petani)
        .with_cookies_from(&post_resp)
        .await
        .assert_ok()
        .assert_inertia();

    map_page
        .equals("flash.success", "Lahan baru berhasil disimpan.")
        .flash("success", "Lahan baru berhasil disimpan.");

    Ok(())
}

#[laravel::test]
async fn creating_field_with_blank_optional_yield_and_price_succeeds(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;

    app.post("/fields")
        .acting_as(&petani)
        .json(json!({
            "name": "Blok Tanpa Harga",
            "region": "Indramayu",
            "commodity": "Padi",
            "planting_date": "2026-10-15",
            "estimated_harvest_date": "2027-01-20",
            "area_ha": 1.5,
            "estimated_yield_ton": "",
            "farmer_price_per_kg": "",
            "geojson": valid_polygon(0.0),
            "centroid_lat": -6.3274,
            "centroid_lng": 108.3215
        }))
        .await
        .assert_redirect_to("/map");

    let saved = Field::query()
        .filter(Field::name.eq("Blok Tanpa Harga"))
        .first_or_fail()
        .await?;
    assert_eq!(saved.estimated_yield_ton, 0.0);
    assert_eq!(saved.farmer_price_per_kg, 0);

    Ok(())
}

#[laravel::test]
async fn moving_field_centroid_recalculates_status_after_clearing_weather_cache(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let field = laravel::model::create!(Field::factory() {
        user: &petani,
        status: "waspada",
    })
    .await?;
    let weather = laravel::model::create!(WeatherCache::factory() {
        field: &field,
        has_warning: true,
        warning_message: Some("Potensi hujan lebat (>50 mm/hari).".to_string()),
    })
    .await?;

    app.put(format!("/fields/{}", field.id))
        .acting_as(&petani)
        .json(json!({
            "geojson": valid_polygon(0.15),
            "centroid_lat": -6.45,
            "centroid_lng": 108.45
        }))
        .await
        .assert_redirect_to("/map");

    app.assert_model_missing(&weather).await;
    assert_eq!(Field::find_or_fail(field.id).await?.status, "sehat");

    Ok(())
}

#[laravel::test]
async fn field_rejects_harvest_date_before_planting_date_on_store_and_partial_update(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;

    let invalid_store = app
        .post("/fields")
        .acting_as(&petani)
        .json(json!({
            "name": "Blok Tanggal Terbalik",
            "region": "Indramayu",
            "commodity": "Padi",
            "planting_date": "2027-02-01",
            "estimated_harvest_date": "2027-01-15",
            "area_ha": 1.5,
            "geojson": valid_polygon(0.0),
            "centroid_lat": -6.3274,
            "centroid_lng": 108.3215
        }))
        .await;
    invalid_store.assert_status(422);
    let errors: serde_json::Value = invalid_store.json();
    assert!(errors["errors"]["estimated_harvest_date"].is_array());

    app.post("/fields")
        .acting_as(&petani)
        .json(json!({
            "name": "Blok Tanggal Sama",
            "region": "Indramayu",
            "commodity": "Padi",
            "planting_date": "2027-01-15",
            "estimated_harvest_date": "2027-01-15",
            "area_ha": 1.5,
            "geojson": valid_polygon(0.0),
            "centroid_lat": -6.3274,
            "centroid_lng": 108.3215
        }))
        .await
        .assert_redirect_to("/map");

    let field = Field::query()
        .filter(Field::name.eq("Blok Tanggal Sama"))
        .first_or_fail()
        .await?;

    let bad_planting = app
        .put(format!("/fields/{}", field.id))
        .acting_as(&petani)
        .json(json!({ "planting_date": "2027-03-01" }))
        .await;
    bad_planting.assert_status(422);
    let body: serde_json::Value = bad_planting.json();
    assert!(body["errors"]["estimated_harvest_date"].is_array());

    let bad_harvest = app
        .put(format!("/fields/{}", field.id))
        .acting_as(&petani)
        .json(json!({ "estimated_harvest_date": "2026-09-01" }))
        .await;
    bad_harvest.assert_status(422);
    let body: serde_json::Value = bad_harvest.json();
    assert!(body["errors"]["estimated_harvest_date"].is_array());

    Ok(())
}

#[laravel::test]
async fn moving_field_centroid_rolls_back_field_and_weather_cache_when_recalculation_fails(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;
    let old_lat = field.centroid_lat;
    let old_lng = field.centroid_lng;

    let weather = laravel::model::create!(WeatherCache {
        field_id: field.id,
        payload_json: json!({ "source": "open-meteo", "daily": { "time": ["2026-12-26"] } }),
        has_warning: true,
        warning_message: Some("Potensi hujan lebat (>50 mm/hari).".to_string()),
        fetched_at: laravel::now(),
    })
    .await?;

    assert_eq!(
        app::actions::scouting::recalculate_field_status(field.id).await?,
        "waspada"
    );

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

    app.put(format!("/fields/{}", field.id))
        .acting_as(&petani)
        .json(json!({
            "geojson": valid_polygon(0.25),
            "centroid_lat": -6.49,
            "centroid_lng": 108.49
        }))
        .await
        .assert_status(500);

    let persisted = Field::find_or_fail(field.id).await?;
    assert!((persisted.centroid_lat - old_lat).abs() < 1e-6);
    assert!((persisted.centroid_lng - old_lng).abs() < 1e-6);
    assert_eq!(persisted.status, "waspada");
    app.assert_model_exists(&weather).await;

    Ok(())
}

