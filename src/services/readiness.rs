use std::collections::HashSet;
use std::time::Duration;

use laravel::db;
use serde::Serialize;
use tracing::warn;

pub const REQUIRED_MIGRATIONS: &[&str] = &[
    "0001_01_01_000000_create_users_table",
    "0001_01_01_000001_create_sessions_table",
    "0001_01_01_000002_create_cache_table",
    "0001_01_01_000003_create_jobs_table",
    "2026_12_25_000001_add_role_and_region_to_users_table",
    "2026_12_25_000002_create_fields_table",
    "2026_12_25_000003_create_scouting_reports_table",
    "2026_12_25_000004_create_market_prices_table",
    "2026_12_25_000005_create_weather_cache_table",
    "2026_12_28_000001_create_push_subscriptions_table",
];

pub const REQUIRED_TABLES: &[&str] = &[
    "users",
    "sessions",
    "fields",
    "scouting_reports",
    "market_prices",
    "weather_cache",
    "push_subscriptions",
];

const READINESS_TIMEOUT: Duration = Duration::from_secs(3);

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct ReadinessReport {
    pub status: &'static str,
    pub ready: bool,
    pub database: &'static str,
    pub pending_migrations: usize,
    pub missing_tables: Vec<&'static str>,
}

impl ReadinessReport {
    pub fn unreachable() -> Self {
        Self {
            status: "not_ready",
            ready: false,
            database: "unreachable",
            pending_migrations: REQUIRED_MIGRATIONS.len(),
            missing_tables: REQUIRED_TABLES.to_vec(),
        }
    }
}

pub async fn check_database_readiness() -> ReadinessReport {
    match tokio::time::timeout(READINESS_TIMEOUT, check_database_readiness_inner()).await {
        Ok(Ok(report)) => report,
        Ok(Err(error)) => {
            warn!(%error, "Database readiness check failed");
            ReadinessReport::unreachable()
        }
        Err(_) => {
            warn!(
                timeout_secs = READINESS_TIMEOUT.as_secs(),
                "Database readiness check timed out"
            );
            ReadinessReport::unreachable()
        }
    }
}

async fn check_database_readiness_inner() -> laravel::Result<ReadinessReport> {
    let connection = db::default_connection()?;

    let row = connection
        .query(
            "SELECT \
             EXISTS(SELECT 1 FROM pg_class WHERE oid = to_regclass('migrations') AND relkind IN ('r', 'p')) AS has_migrations, \
             EXISTS(SELECT 1 FROM pg_class WHERE oid = to_regclass('users') AND relkind IN ('r', 'p')) AS has_users, \
             EXISTS(SELECT 1 FROM pg_class WHERE oid = to_regclass('sessions') AND relkind IN ('r', 'p')) AS has_sessions, \
             EXISTS(SELECT 1 FROM pg_class WHERE oid = to_regclass('fields') AND relkind IN ('r', 'p')) AS has_fields, \
             EXISTS(SELECT 1 FROM pg_class WHERE oid = to_regclass('scouting_reports') AND relkind IN ('r', 'p')) AS has_scouting_reports, \
             EXISTS(SELECT 1 FROM pg_class WHERE oid = to_regclass('market_prices') AND relkind IN ('r', 'p')) AS has_market_prices, \
             EXISTS(SELECT 1 FROM pg_class WHERE oid = to_regclass('weather_cache') AND relkind IN ('r', 'p')) AS has_weather_cache, \
             EXISTS(SELECT 1 FROM pg_class WHERE oid = to_regclass('push_subscriptions') AND relkind IN ('r', 'p')) AS has_push_subscriptions",
        )
        .use_write_connection()
        .select_one()
        .await?
        .ok_or_else(|| laravel::Error::msg("Readiness probe returned no row"))?;

    let has_migrations_table = row.try_get::<bool>("has_migrations")?;
    let mut missing_tables = Vec::new();
    for (&table, col) in REQUIRED_TABLES.iter().zip([
        "has_users",
        "has_sessions",
        "has_fields",
        "has_scouting_reports",
        "has_market_prices",
        "has_weather_cache",
        "has_push_subscriptions",
    ]) {
        if !row.try_get::<bool>(col)? {
            missing_tables.push(table);
        }
    }

    let pending_migrations = if has_migrations_table {
        let rows = connection
            .query("SELECT migration FROM migrations")
            .use_write_connection()
            .select()
            .await?;

        let applied: HashSet<String> = rows
            .into_iter()
            .map(|row| row.try_get::<String>("migration"))
            .collect::<laravel::Result<_>>()?;

        REQUIRED_MIGRATIONS
            .iter()
            .filter(|migration| !applied.contains(**migration))
            .count()
    } else {
        REQUIRED_MIGRATIONS.len()
    };

    let ready = pending_migrations == 0 && missing_tables.is_empty();
    let status = if ready { "ok" } else { "not_ready" };

    Ok(ReadinessReport {
        status,
        ready,
        database: "ok",
        pending_migrations,
        missing_tables,
    })
}
