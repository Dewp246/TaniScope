use laravel::prelude::*;
use serde::Serialize;

use crate::models::{Field, FieldPolicy, User};
use crate::services::open_meteo::get_or_refresh_weather;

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
) -> laravel::Result<Response> {
    user.authorize(FieldPolicy::view, &field).await?;

    let cache = get_or_refresh_weather(&field).await?;

    Ok(Json(WeatherCacheItem {
        field_id: cache.field_id,
        payload_json: cache.payload_json,
        has_warning: cache.has_warning,
        warning_message: cache.warning_message,
        fetched_at: cache.fetched_at,
    })
    .into_response())
}
