use laravel::console::{Console, command};

use crate::services::readiness::{REQUIRED_MIGRATIONS, REQUIRED_TABLES, check_database_readiness};

/// Verify PostgreSQL connectivity, applied migrations, and core tables before demo or deploy.
#[command("db:ready")]
pub async fn db_ready(console: &mut Console) -> laravel::Result<u8> {
    let report = check_database_readiness().await;

    if report.ready {
        console.info(format!(
            "Database TaniScope siap (status: {}, migrasi lengkap: {}/{}, tabel inti: {}/{}).",
            report.database,
            REQUIRED_MIGRATIONS.len(),
            REQUIRED_MIGRATIONS.len(),
            REQUIRED_TABLES.len(),
            REQUIRED_TABLES.len(),
        ));
        return Ok(0);
    }

    let missing = if report.missing_tables.is_empty() {
        "-".to_string()
    } else {
        report.missing_tables.join(", ")
    };

    console.error(format!(
        "Database belum siap (status: {}, database: {}, pending_migrations: {}, missing_tables: [{}]).",
        report.status, report.database, report.pending_migrations, missing
    ));

    if report.database == "ok" {
        console.warn("Jalankan `migrate --force` lalu ulangi `db:ready`.");
    } else {
        console.warn(
            "Periksa koneksi PostgreSQL/Supabase (gunakan Session Pooler port 5432 + sslmode=require).",
        );
    }

    Ok(1)
}
