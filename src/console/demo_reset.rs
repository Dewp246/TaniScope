use laravel::console::{Console, command};

use crate::actions::demo_seed::{reset_and_seed_sample_dataset, seed_demo_users};

/// Wipe fields/scouting/weather/prices and re-seed pristine TaniScope demo data.
#[command("demo:reset")]
pub async fn demo_reset(
    /// Force reset without confirmation in production.
    #[arg(long)]
    force: bool,
    console: &mut Console,
) -> laravel::Result<u8> {
    if !console.confirm_to_proceed(force).await? {
        return Ok(1);
    }

    let users = seed_demo_users().await?;
    let summary = reset_and_seed_sample_dataset(&users.admin).await?;

    console.info(format!(
        "Demo TaniScope direset: {} lahan, {} laporan scouting, {} harga pasar, {} cache cuaca.",
        summary.fields_created,
        summary.scouting_reports_created,
        summary.market_prices_created,
        summary.weather_caches_created,
    ));

    Ok(0)
}
