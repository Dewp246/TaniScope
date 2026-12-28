use std::fs;
use std::path::Path;

use app::services::readiness::{REQUIRED_MIGRATIONS, REQUIRED_TABLES};
use laravel::db;
use laravel::testing::prelude::*;
use serde_json::Value;

#[test]
fn required_migrations_matches_database_migrations_directory() {
    let migrations_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("database/migrations");
    let mut disk_migrations: Vec<String> = fs::read_dir(&migrations_dir)
        .expect("database/migrations directory should exist")
        .filter_map(|entry| {
            let path = entry.ok()?.path();
            if path.extension().and_then(|ext| ext.to_str()) == Some("rs") {
                path.file_stem()
                    .and_then(|stem| stem.to_str())
                    .map(ToString::to_string)
            } else {
                None
            }
        })
        .collect();
    disk_migrations.sort();

    let expected: Vec<String> = REQUIRED_MIGRATIONS
        .iter()
        .map(|name| (*name).to_string())
        .collect();

    assert_eq!(disk_migrations.len(), 10);
    assert_eq!(disk_migrations, expected);
}

#[laravel::test]
async fn ready_endpoint_and_cli_succeed_when_database_is_migrated(
    app: Application,
) -> laravel::Result<()> {
    let response = app.get("/ready").await;
    response.assert_status(200);

    let body: Value = response.json();
    assert_eq!(body["status"], "ok");
    assert_eq!(body["ready"], true);
    assert_eq!(body["database"], "ok");
    assert_eq!(body["pending_migrations"], 0);
    assert_eq!(body["missing_tables"], serde_json::json!([]));

    app.command("db:ready").await.assert_successful();

    Ok(())
}

#[laravel::test]
async fn ready_returns_503_and_cli_fails_when_migration_row_or_table_is_missing(
    app: Application,
) -> laravel::Result<()> {
    let conn = db::default_connection()?;
    conn.query("DELETE FROM migrations WHERE migration = '2026_12_25_000005_create_weather_cache_table'")
        .statement()
        .await?;
    conn.query("DROP TABLE weather_cache").statement().await?;

    let response = app.get("/ready").await;
    response.assert_status(503);

    let body: Value = response.json();
    assert_eq!(body["status"], "not_ready");
    assert_eq!(body["ready"], false);
    assert_eq!(body["database"], "ok");
    assert_eq!(body["pending_migrations"], 1);
    assert_eq!(body["missing_tables"], serde_json::json!(["weather_cache"]));

    app.command("db:ready").await.assert_exit_code(1);

    Ok(())
}

#[laravel::test]
async fn ready_returns_503_without_500_when_migrations_table_is_absent(
    app: Application,
) -> laravel::Result<()> {
    let conn = db::default_connection()?;
    conn.query("DROP TABLE migrations").statement().await?;
    conn.query(
        "DROP TABLE push_subscriptions, weather_cache, scouting_reports, fields, market_prices, sessions, users CASCADE",
    )
    .statement()
    .await?;

    let response = app.get("/ready").await;
    response.assert_status(503);

    let body: Value = response.json();
    assert_eq!(body["status"], "not_ready");
    assert_eq!(body["ready"], false);
    assert_eq!(body["database"], "ok");
    assert_eq!(body["pending_migrations"], 10);

    let missing: Vec<String> = body["missing_tables"]
        .as_array()
        .expect("missing_tables should be an array")
        .iter()
        .filter_map(|v| v.as_str().map(ToString::to_string))
        .collect();
    let expected_tables: Vec<String> = REQUIRED_TABLES
        .iter()
        .map(|name| (*name).to_string())
        .collect();
    assert_eq!(missing, expected_tables);

    app.command("db:ready").await.assert_exit_code(1);

    Ok(())
}

#[tokio::test]
async fn ready_returns_503_without_leaking_credentials_when_database_is_unreachable() {
    let app = app::configure()
        .for_testing(env!("CARGO_MANIFEST_DIR"))
        .with_envs([
            (
                "DATABASE_URL",
                "postgres://taniscope_user:secret_demo_pw_999@127.0.0.1:1/taniscope_down",
            ),
            ("SESSION_DRIVER", "memory"),
            ("CACHE_STORE", "memory"),
        ])
        .create();

    let response = app.get("/ready").await;
    response.assert_status(503);

    let raw_body = response.text();
    for secret in [
        "secret_demo_pw_999",
        "taniscope_user",
        "127.0.0.1:1",
        "postgres://",
        "taniscope_down",
    ] {
        assert!(
            !raw_body.contains(secret),
            "readiness error response must not leak `{secret}`, got: {raw_body}"
        );
    }

    let body: Value = response.json();
    assert_eq!(body["status"], "not_ready");
    assert_eq!(body["ready"], false);
    assert_eq!(body["database"], "unreachable");
    assert_eq!(body["pending_migrations"], 10);
}

#[laravel::test]
async fn readiness_check_uses_at_most_two_queries_when_migrated(
    app: Application,
) -> laravel::Result<()> {
    use std::sync::Arc;
    use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

    let active = Arc::new(AtomicBool::new(false));
    let count = Arc::new(AtomicUsize::new(0));
    let active_cb = Arc::clone(&active);
    let count_cb = Arc::clone(&count);

    laravel::db::listen(move |_| {
        if active_cb.load(Ordering::SeqCst) {
            count_cb.fetch_add(1, Ordering::SeqCst);
        }
    });

    active.store(true, Ordering::SeqCst);
    let response = app.get("/ready").await;
    active.store(false, Ordering::SeqCst);

    response.assert_status(200);
    let observed_queries = count.load(Ordering::SeqCst);
    assert!(
        observed_queries <= 2,
        "expected readiness check to execute at most 2 SQL round-trips, executed {observed_queries}"
    );

    Ok(())
}

