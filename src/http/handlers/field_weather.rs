use laravel::prelude::*;
use serde::Serialize;

use crate::models::{Field, FieldPolicy, User};
use crate::services::open_meteo::get_or_refresh_weather_with_options;

#[laravel::query]
pub struct WeatherQuery {
    #[serde(default)]
    pub refresh: Option<String>,
}

#[derive(Serialize)]
struct WeatherCacheItem {
    field_id: u64,
    payload_json: serde_json::Value,
    has_warning: bool,
    warning_message: Option<String>,
    fetched_at: laravel::time::Timestamp,
}

pub async fn show(
    Authenticated(user): Authenticated<User>,
    field: Field,
    Query(query): Query<WeatherQuery>,
) -> laravel::Result<Response> {
    user.authorize(FieldPolicy::view, &field).await?;

    let force_refresh = matches!(
        query
            .refresh
            .as_deref()
            .map(|value| value.trim().to_ascii_lowercase())
            .as_deref(),
        Some("1" | "true" | "yes")
    );

    let cache = get_or_refresh_weather_with_options(&field, force_refresh).await?;

    Ok(Json(WeatherCacheItem {
        field_id: cache.field_id,
        payload_json: cache.payload_json,
        has_warning: cache.has_warning,
        warning_message: cache.warning_message,
        fetched_at: cache.fetched_at,
    })
    .into_response())
}
