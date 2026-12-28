use laravel::console::{Console, command};

use crate::models::Field;
use crate::services::open_meteo::{WeatherFetchOutcome, get_or_refresh_weather_with_outcome};
use crate::services::web_push::notify_weather_warning;

/// Warm Open-Meteo weather caches for all registered fields and dispatch Web Push alerts.
#[command("weather:warm")]
pub async fn weather_warm(
    /// Force refresh even when cached weather is still within TTL.
    #[arg(long)]
    force: bool,
    console: &mut Console,
) -> laravel::Result<()> {
    let fields = Field::query().order_by(Field::id.asc()).get().await?;
    let mut live_count = 0usize;
    let mut cached_count = 0usize;
    let mut fallback_count = 0usize;
    let mut failed_count = 0usize;
    let mut push_sent_count = 0usize;

    for field in &fields {
        match get_or_refresh_weather_with_outcome(field, force).await {
            Ok((cache, WeatherFetchOutcome::Live)) => {
                live_count += 1;
                if cache.has_warning {
                    let message = cache
                        .warning_message
                        .as_deref()
                        .filter(|m| !m.trim().is_empty())
                        .unwrap_or("Terdeteksi potensi cuaca ekstrem pada prakiraan 7 hari.");
                    match notify_weather_warning(field, message).await {
                        Ok(summary) => push_sent_count += summary.sent,
                        Err(error) => console.warn(format!(
                            "Gagal mengirim Web Push cuaca untuk lahan #{} ({}): {error}",
                            field.id, field.name
                        )),
                    }
                }
            }
            Ok((_, WeatherFetchOutcome::Cached)) => cached_count += 1,
            Ok((_, WeatherFetchOutcome::StaleFallback | WeatherFetchOutcome::SyntheticFallback)) => {
                fallback_count += 1;
            }
            Err(error) => {
                failed_count += 1;
                console.warn(format!(
                    "Gagal memperbarui cuaca untuk lahan #{} ({}): {error}",
                    field.id, field.name
                ));
            }
        }
    }

    console.info(format!(
        "Weather cache selesai dipanaskan untuk {} lahan ({} open-meteo, {} cache, {} fallback, {} gagal, {} push terkirim).",
        fields.len(),
        live_count,
        cached_count,
        fallback_count,
        failed_count,
        push_sent_count,
    ));

    Ok(())
}
