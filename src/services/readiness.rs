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
];

pub const REQUIRED_TABLES: &[&str] = &[
    "users",
    "sessions",
    "fields",
    "scouting_reports",
    "market_prices",
    "weather_cache",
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

    connection
        .query("SELECT 1")
        .use_write_connection()
        .scalar::<i32>()
        .await?;

    let has_migrations_table = connection.schema().has_table("migrations").await?;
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

    let mut missing_tables = Vec::new();
    for &table in REQUIRED_TABLES {
        if !connection.schema().has_table(table).await? {
            missing_tables.push(table);
        }
    }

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
