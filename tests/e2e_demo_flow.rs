use app::actions::demo_seed::{seed_demo_users, seed_sample_dataset};
use app::actions::scouting::recommendation_for;
use app::models::{Field, MarketPrice, ScoutingReport, User};
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn full_demo_flow_new_petani_field_scouting_and_admin_followup_persists(
    app: Application,
) -> laravel::Result<()> {
    // 1. Seed akun & dataset demo realistis (15 lahan sampel + 12 harga pasar).
    let demo_users = seed_demo_users().await?;
    let seeded = seed_sample_dataset(&demo_users.admin).await?;
    assert_eq!(seeded.fields_created, 15);
    assert_eq!(seeded.market_prices_created, 12);

    // 2. Daftar akun petani baru dan verifikasi redirect ke /map.
    app.post("/register")
        .json(json!({
            "name": "Petani Uji Demo",
            "email": "petani.baru@taniscope.id",
            "password": "Password123!",
            "password_confirmation": "Password123!",
            "region": "Indramayu"
        }))
        .await
        .assert_redirect_to("/map");

    let new_petani = User::query()
        .filter(User::email.eq("petani.baru@taniscope.id"))
        .first_or_fail()
        .await?;
    assert_eq!(new_petani.role, "petani");

    // 3. Petani baru mulai dengan 0 lahan & 0 scouting (tidak bocor lahan sampel).
    let initial_map = app
        .get("/map")
        .acting_as(&new_petani)
        .await
        .assert_ok()
        .assert_inertia();
    initial_map
        .component("Map")
        .has_count("fields", 0)
        .has_count("scouting_reports", 0);

    let initial_dashboard = app
        .get("/dashboard")
        .acting_as(&new_petani)
        .await
        .assert_ok()
        .assert_inertia();
    initial_dashboard
        .component("Dashboard")
        .has_count("fields", 0)
        .has_count("scouting_reports", 0)
        .equals("kpi.total_fields", 0)
        .equals("kpi.open_scouting_count", 0);

    // 4. Tambah 1 petak baru sebagai petani baru.
    app.post("/fields")
        .acting_as(&new_petani)
        .json(json!({
            "name": "Petak Uji Coba Indramayu",
            "region": "Indramayu",
            "commodity": "Padi",
            "planting_date": "2026-10-15",
            "estimated_harvest_date": "2027-01-20",
            "area_ha": 2.5,
            "estimated_yield_ton": 14.0,
            "farmer_price_per_kg": 6900,
            "geojson": {
                "type": "Polygon",
                "coordinates": [[
                    [108.3201, -6.3264],
                    [108.3228, -6.3262],
                    [108.3230, -6.3285],
                    [108.3202, -6.3286],
                    [108.3201, -6.3264]
                ]]
            },
            "centroid_lat": -6.3271,
            "centroid_lng": 108.3219
        }))
        .await
        .assert_redirect_to("/map");

    // 5. Pastikan petak baru muncul di /map dengan status sehat.
    app.get("/map")
        .acting_as(&new_petani)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Map")
        .has_count("fields", 1)
        .equals("fields.0.name", "Petak Uji Coba Indramayu")
        .equals("fields.0.status", "sehat");

    let new_field = Field::query()
        .filter(Field::user_id.eq(new_petani.id))
        .first_or_fail()
        .await?;

    // 6. Tambah 1 laporan scouting severity tinggi pada petak tersebut.
    app.post(format!("/fields/{}/scouting", new_field.id))
        .acting_as(&new_petani)
        .json(json!({
            "lat": -6.3271,
            "lng": 108.3219,
            "issue_type": "hama",
            "severity": "tinggi",
            "notes": "Wereng coklat di petak uji"
        }))
        .await
        .assert_redirect_to("/map");

    // 7. Pastikan status lahan otomatis menjadi kritis dan laporan open + rekomendasi muncul.
    let map_after_scouting = app
        .get("/map")
        .acting_as(&new_petani)
        .await
        .assert_ok()
        .assert_inertia();
    map_after_scouting
        .component("Map")
        .equals("fields.0.status", "kritis")
        .has_count("scouting_reports", 1)
        .equals("scouting_reports.0.status", "open")
        .equals(
            "scouting_reports.0.recommendation",
            recommendation_for("hama", "tinggi"),
        );

    app.get("/dashboard")
        .acting_as(&new_petani)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Dashboard")
        .equals("kpi.critical_fields_count", 1)
        .equals("kpi.open_scouting_count", 1)
        .equals("scouting_reports.0.status", "open");

    let report = ScoutingReport::query()
        .filter(ScoutingReport::field_id.eq(new_field.id))
        .first_or_fail()
        .await?;

    // 8. Login sebagai Demo Admin.
    app.post("/login/demo")
        .json(json!({ "role": "admin" }))
        .await
        .assert_redirect_to("/dashboard");

    // 9. Tindak lanjuti laporan scouting: ditindaklanjuti -> selesai.
    app.patch(format!("/scouting/{}/status", report.id))
        .acting_as(&demo_users.admin)
        .json(json!({ "status": "ditindaklanjuti" }))
        .await
        .assert_redirect();

    app.get("/dashboard")
        .acting_as(&demo_users.admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Dashboard")
        .equals("fields.0.id", new_field.id)
        .equals("fields.0.status", "kritis")
        .equals("scouting_reports.0.id", report.id)
        .equals("scouting_reports.0.status", "ditindaklanjuti");

    app.get("/map")
        .acting_as(&demo_users.admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Map")
        .equals("fields.0.status", "kritis")
        .equals("scouting_reports.0.status", "ditindaklanjuti");

    app.patch(format!("/scouting/{}/status", report.id))
        .acting_as(&demo_users.admin)
        .json(json!({ "status": "selesai" }))
        .await
        .assert_redirect();

    app.get("/dashboard")
        .acting_as(&demo_users.admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Dashboard")
        .equals("fields.0.status", "sehat")
        .equals("scouting_reports.0.status", "selesai");

    app.get("/map")
        .acting_as(&demo_users.admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Map")
        .equals("fields.0.status", "sehat")
        .equals("scouting_reports.0.status", "selesai");

    // 10. Edit salah satu entri harga pasar sebagai admin.
    let target_price = MarketPrice::query()
        .order_by(MarketPrice::id.asc())
        .first_or_fail()
        .await?;

    app.travel(5.minutes());

    app.put(format!("/prices/{}", target_price.id))
        .acting_as(&demo_users.admin)
        .json(json!({
            "commodity": target_price.commodity,
            "region": target_price.region,
            "avg_farmer_price": 7500,
            "market_price": 16500,
            "het_price": 15000,
            "stock_status": "defisit"
        }))
        .await
        .assert_redirect_to("/prices");

    // 11. Verifikasi persistensi lintas halaman setelah mutasi.
    app.get("/prices")
        .acting_as(&demo_users.admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Prices")
        .equals("market_prices.0.id", target_price.id)
        .equals("market_prices.0.market_price", 16500)
        .equals("market_prices.0.het_price", 15000)
        .equals("market_prices.0.stock_status", "defisit");

    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Home")
        .equals("fields.0.name", "Petak Uji Coba Indramayu")
        .equals("fields.0.status", "sehat")
        .equals("market_prices.0.id", target_price.id)
        .equals("market_prices.0.market_price", 16500)
        .equals("market_prices.0.stock_status", "defisit");

    app.get("/map")
        .acting_as(&new_petani)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Map")
        .has_count("fields", 1)
        .equals("fields.0.status", "sehat")
        .equals("scouting_reports.0.status", "selesai");

    Ok(())
}
