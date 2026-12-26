use app::actions::scouting::{recalculate_field_status, recommendation_for};
use app::models::{Field, ScoutingReport, User, WeatherCache};
use laravel::model::{create, update};
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn mitigation_matrix_covers_all_12_issue_severity_combinations(
    _app: Application,
) -> laravel::Result<()> {
    let issues = ["hama", "genangan", "kekeringan", "penyakit"];
    let severities = ["rendah", "sedang", "tinggi"];

    for issue in issues {
        for severity in severities {
            let text = recommendation_for(issue, severity);
            assert!(
                !text.trim().is_empty(),
                "missing recommendation for ({issue}, {severity})"
            );
        }
    }

    assert!(recommendation_for("hama", "tinggi").contains("Penyuluh Pertanian"));
    assert!(recommendation_for("genangan", "sedang").contains("parit pembuangan"));
    assert!(recommendation_for("kekeringan", "rendah").contains("mulsa organik"));
    assert!(recommendation_for("penyakit", "tinggi").contains("Karantina petak sakit"));

    Ok(())
}

#[laravel::test]
async fn creating_scouting_report_populates_recommendation_and_updates_field_status(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;

    app.post(format!("/fields/{}/scouting", field.id))
        .acting_as(&petani)
        .json(json!({
            "lat": -6.3271,
            "lng": 108.3219,
            "issue_type": "hama",
            "severity": "rendah",
            "notes": "Ada ulat di pinggir petak."
        }))
        .await
        .assert_redirect_to("/map");

    let report = ScoutingReport::query()
        .filter(ScoutingReport::field_id.eq(field.id))
        .first_or_fail()
        .await?;
    assert_eq!(report.status, "open");
    assert_eq!(report.recommendation, recommendation_for("hama", "rendah"));

    let updated = Field::find_or_fail(field.id).await?;
    assert_eq!(updated.status, "waspada");

    app.post(format!("/fields/{}/scouting", field.id))
        .acting_as(&petani)
        .json(json!({
            "lat": -6.3272,
            "lng": 108.3220,
            "issue_type": "penyakit",
            "severity": "tinggi",
            "notes": "Serangan blas meluas."
        }))
        .await
        .assert_redirect_to("/map");

    let critical = Field::find_or_fail(field.id).await?;
    assert_eq!(critical.status, "kritis");

    Ok(())
}

#[laravel::test]
async fn combined_scouting_and_weather_warning_status_precedence(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let admin = User::factory().admin().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;

    let mut weather = create!(WeatherCache {
        field_id: field.id,
        payload_json: json!({ "daily": { "time": ["2026-12-25"] } }),
        has_warning: true,
        warning_message: Some("Potensi hujan lebat (>50 mm/hari).".to_string()),
        fetched_at: laravel::now(),
    })
    .await?;

    assert_eq!(recalculate_field_status(field.id).await?, "waspada");

    app.post(format!("/fields/{}/scouting", field.id))
        .acting_as(&petani)
        .json(json!({
            "lat": -6.3271,
            "lng": 108.3219,
            "issue_type": "genangan",
            "severity": "sedang",
            "notes": "Air menggenang di bagian selatan."
        }))
        .await
        .assert_redirect_to("/map");

    assert_eq!(Field::find_or_fail(field.id).await?.status, "kritis");

    let report = ScoutingReport::query()
        .filter(ScoutingReport::field_id.eq(field.id))
        .first_or_fail()
        .await?;

    app.patch(format!("/scouting/{}/status", report.id))
        .acting_as(&admin)
        .json(json!({ "status": "selesai" }))
        .await
        .assert_redirect();

    assert_eq!(Field::find_or_fail(field.id).await?.status, "waspada");

    update!(weather {
        has_warning: false,
        warning_message: None::<String>,
    })
    .await?;

    assert_eq!(recalculate_field_status(field.id).await?, "sehat");
    assert_eq!(Field::find_or_fail(field.id).await?.status, "sehat");

    Ok(())
}

#[laravel::test]
async fn scouting_routes_enforce_rbac(app: Application) -> laravel::Result<()> {
    let petani_a = User::factory().petani().create().await?;
    let petani_b = User::factory().petani().create().await?;
    let admin = User::factory().admin().create().await?;
    let field = Field::factory()
        .for_(Field::user, &petani_a)
        .create()
        .await?;

    app.post(format!("/fields/{}/scouting", field.id))
        .acting_as(&petani_b)
        .json(json!({
            "lat": -6.3271,
            "lng": 108.3219,
            "issue_type": "hama",
            "severity": "rendah",
            "notes": "Tidak sah."
        }))
        .await
        .assert_status(403);

    app.post(format!("/fields/{}/scouting", field.id))
        .acting_as(&admin)
        .json(json!({
            "lat": -6.3271,
            "lng": 108.3219,
            "issue_type": "hama",
            "severity": "sedang",
            "notes": "Laporan penyuluh."
        }))
        .await
        .assert_redirect_to("/map");

    let report = ScoutingReport::query()
        .filter(ScoutingReport::field_id.eq(field.id))
        .first_or_fail()
        .await?;

    app.patch(format!("/scouting/{}/status", report.id))
        .acting_as(&petani_a)
        .json(json!({ "status": "ditindaklanjuti" }))
        .await
        .assert_status(403);

    app.patch(format!("/scouting/{}/status", report.id))
        .acting_as(&petani_a)
        .json(json!({ "status": "bogus" }))
        .await
        .assert_status(403);

    app.patch(format!("/scouting/{}/status", report.id))
        .acting_as(&admin)
        .json(json!({ "status": "ditindaklanjuti" }))
        .await
        .assert_redirect();

    assert_eq!(
        ScoutingReport::find_or_fail(report.id).await?.status,
        "ditindaklanjuti"
    );

    Ok(())
}

#[laravel::test]
async fn creating_scouting_report_with_blank_notes_succeeds(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;

    app.post(format!("/fields/{}/scouting", field.id))
        .acting_as(&petani)
        .json(json!({
            "lat": -6.3271,
            "lng": 108.3219,
            "issue_type": "hama",
            "severity": "rendah",
            "notes": ""
        }))
        .await
        .assert_redirect_to("/map");

    let report = ScoutingReport::query()
        .filter(ScoutingReport::field_id.eq(field.id))
        .first_or_fail()
        .await?;
    assert_eq!(report.notes, "");

    Ok(())
}

#[laravel::test]
async fn creating_scouting_report_rolls_back_when_status_recalculation_fails(
    app: Application,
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

    app.post(format!("/fields/{}/scouting", field.id))
        .acting_as(&petani)
        .json(json!({
            "lat": -6.3271,
            "lng": 108.3219,
            "issue_type": "hama",
            "severity": "tinggi",
            "notes": "Seharusnya ikut ter-rollback jika recalculate gagal."
        }))
        .await
        .assert_status(500);

    let count = ScoutingReport::query()
        .filter(ScoutingReport::field_id.eq(field.id))
        .count()
        .await?;
    assert_eq!(count, 0);
    assert_eq!(Field::find_or_fail(field.id).await?.status, "sehat");

    Ok(())
}

#[laravel::test]
async fn updating_scouting_status_rolls_back_when_status_recalculation_fails(
    app: Application,
) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let admin = User::factory().admin().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;

    app.post(format!("/fields/{}/scouting", field.id))
        .acting_as(&petani)
        .json(json!({
            "lat": -6.3271,
            "lng": 108.3219,
            "issue_type": "hama",
            "severity": "tinggi",
            "notes": "Laporan kritis awal."
        }))
        .await
        .assert_redirect_to("/map");

    let report = ScoutingReport::query()
        .filter(ScoutingReport::field_id.eq(field.id))
        .first_or_fail()
        .await?;
    assert_eq!(Field::find_or_fail(field.id).await?.status, "kritis");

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

    app.patch(format!("/scouting/{}/status", report.id))
        .acting_as(&admin)
        .json(json!({ "status": "selesai" }))
        .await
        .assert_status(500);

    assert_eq!(ScoutingReport::find_or_fail(report.id).await?.status, "open");
    assert_eq!(Field::find_or_fail(field.id).await?.status, "kritis");

    Ok(())
}

#[laravel::test]
async fn concurrent_weather_and_scouting_updates_serialize_without_losing_critical_status(
    app: Application,
) -> laravel::Result<()> {
    use std::sync::Arc;
    use std::time::Duration;
    use tokio::sync::Notify;

    let petani = User::factory().petani().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;
    let field_id = field.id;

    let weather_written = Arc::new(Notify::new());
    let weather_signal = Arc::clone(&weather_written);

    let app_weather = app.clone();
    let weather_tx = app_weather.scope(async move || {
        laravel::db::transaction(async |_| {
            create!(WeatherCache {
                field_id: field_id,
                payload_json: json!({ "source": "open-meteo", "daily": { "time": ["2026-12-26"] } }),
                has_warning: true,
                warning_message: Some("Potensi hujan lebat (>50 mm/hari).".to_string()),
                fetched_at: laravel::now(),
            })
            .await?;

            recalculate_field_status(field_id).await?;
            weather_signal.notify_one();
            tokio::time::sleep(Duration::from_millis(150)).await;
            Ok(())
        })
        .await
    });

    let scouting_req = async {
        weather_written.notified().await;
        app.post(format!("/fields/{field_id}/scouting"))
            .acting_as(&petani)
            .json(json!({
                "lat": -6.3271,
                "lng": 108.3219,
                "issue_type": "genangan",
                "severity": "sedang",
                "notes": "Genangan bersamaan dengan update cuaca."
            }))
            .await
            .assert_redirect_to("/map");
    };

    let (tx_res, ()) = tokio::join!(weather_tx, scouting_req);
    tx_res?;

    assert_eq!(Field::find_or_fail(field_id).await?.status, "kritis");

    Ok(())
}

#[laravel::test]
async fn status_mutations_acquire_field_row_lock_for_update_before_child_ops(
    app: Application,
) -> laravel::Result<()> {
    use std::sync::{Arc, Mutex};

    let petani = User::factory().petani().create().await?;
    let admin = User::factory().admin().create().await?;
    let field = Field::factory().for_(Field::user, &petani).create().await?;

    let captured_sql = Arc::new(Mutex::new(Vec::<String>::new()));
    let active = Arc::new(std::sync::atomic::AtomicBool::new(false));
    let sql_cb = Arc::clone(&captured_sql);
    let active_cb = Arc::clone(&active);

    laravel::db::listen(move |info| {
        if active_cb.load(std::sync::atomic::Ordering::SeqCst) {
            sql_cb
                .lock()
                .expect("sql log mutex")
                .push(info.sql.to_ascii_lowercase());
        }
    });

    // 1. field_scouting::store harus mengunci baris `fields` (FOR UPDATE) sebelum insert scouting_reports.
    active.store(true, std::sync::atomic::Ordering::SeqCst);
    app.post(format!("/fields/{}/scouting", field.id))
        .acting_as(&petani)
        .json(json!({
            "lat": -6.3271,
            "lng": 108.3219,
            "issue_type": "hama",
            "severity": "rendah",
            "notes": "Cek urutan lock FOR UPDATE"
        }))
        .await
        .assert_redirect_to("/map");
    active.store(false, std::sync::atomic::Ordering::SeqCst);

    let store_queries = std::mem::take(&mut *captured_sql.lock().expect("sql log mutex"));
    let lock_pos = store_queries
        .iter()
        .position(|sql| sql.contains("from fields") && sql.contains("for update"))
        .expect("expected FOR UPDATE lock on fields during scouting store");
    let insert_pos = store_queries
        .iter()
        .position(|sql| sql.contains("insert into") && sql.contains("scouting_reports"))
        .expect("expected INSERT into scouting_reports");
    assert!(
        lock_pos < insert_pos,
        "fields FOR UPDATE lock (idx {lock_pos}) must precede INSERT into scouting_reports (idx {insert_pos}); queries: {store_queries:?}"
    );

    // 2. scouting_statuses::update juga harus mengunci `fields` sebelum update scouting_reports.
    let report = ScoutingReport::query()
        .filter(ScoutingReport::field_id.eq(field.id))
        .first_or_fail()
        .await?;

    active.store(true, std::sync::atomic::Ordering::SeqCst);
    app.patch(format!("/scouting/{}/status", report.id))
        .acting_as(&admin)
        .json(json!({ "status": "selesai" }))
        .await
        .assert_redirect();
    active.store(false, std::sync::atomic::Ordering::SeqCst);

    let update_queries = std::mem::take(&mut *captured_sql.lock().expect("sql log mutex"));
    let lock_pos = update_queries
        .iter()
        .position(|sql| sql.contains("from fields") && sql.contains("for update"))
        .expect("expected FOR UPDATE lock on fields during scouting status update");
    let update_report_pos = update_queries
        .iter()
        .position(|sql| sql.starts_with("update ") && sql.contains("scouting_reports"))
        .expect("expected UPDATE on scouting_reports");
    assert!(
        lock_pos < update_report_pos,
        "fields FOR UPDATE lock (idx {lock_pos}) must precede UPDATE on scouting_reports (idx {update_report_pos}); queries: {update_queries:?}"
    );

    Ok(())
}



