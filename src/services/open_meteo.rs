use laravel::http::client;
use laravel::model::row;
use laravel::time::ToSpan;
use serde_json::{Value, json};
use tracing::warn;

use crate::config::taniscope::TaniscopeConfig;
use crate::models::{Field, WeatherCache};

pub fn evaluate_weather_warnings(payload: &Value) -> (bool, Option<String>) {
    let Some(daily) = payload.get("daily").and_then(Value::as_object) else {
        return (false, None);
    };

    let precip = f64_series(daily.get("precipitation_sum"));
    let temp_max = f64_series(daily.get("temperature_2m_max"));
    let wind_max = f64_series(daily.get("wind_gusts_10m_max"));

    let mut messages: Vec<&'static str> = Vec::new();

    if precip.iter().flatten().any(|&mm| mm > 50.0) {
        messages.push("Potensi hujan lebat (>50 mm/hari) — periksa drainase dan pematang sawah.");
    }

    let mut consecutive_dry_hot = 0usize;
    let mut has_drought_risk = false;
    for (rain, temp) in precip.iter().zip(temp_max.iter()) {
        if let (Some(rain), Some(temp)) = (*rain, *temp)
            && rain < 1.0
            && temp > 35.0
        {
            consecutive_dry_hot += 1;
            if consecutive_dry_hot >= 5 {
                has_drought_risk = true;
                break;
            }
        } else {
            consecutive_dry_hot = 0;
        }
    }
    if has_drought_risk {
        messages.push("Potensi kering & suhu tinggi (>35°C) — jadwalkan irigasi bertahap.");
    }

    if wind_max.iter().flatten().any(|&kmh| kmh > 40.0) {
        messages.push("Potensi angin kencang (>40 km/jam) — waspadai tanaman rebah.");
    }

    if messages.is_empty() {
        (false, None)
    } else {
        (true, Some(messages.join(" ")))
    }
}

pub fn fallback_weather_payload(lat: f64, lng: f64) -> Value {
    let base_date = laravel::now().in_tz("Asia/Jakarta").unwrap_or_else(|_| {
        laravel::now()
            .in_tz("UTC")
            .expect("UTC timezone is always valid")
    });

    let dates: Vec<String> = (0..7)
        .map(|day| {
            let shifted = base_date
                .date()
                .checked_add(day.days())
                .unwrap_or_else(|_| base_date.date());
            shifted.to_string()
        })
        .collect();

    json!({
        "source": "fallback",
        "latitude": lat,
        "longitude": lng,
        "timezone": "Asia/Jakarta",
        "daily": {
            "time": dates,
            "temperature_2m_max": [31.5, 31.8, 31.2, 32.0, 31.6, 31.4, 31.7],
            "temperature_2m_min": [24.0, 23.8, 24.1, 24.2, 23.9, 24.0, 23.7],
            "precipitation_sum": [8.4, 11.2, 6.5, 4.0, 9.8, 7.1, 5.6],
            "wind_gusts_10m_max": [18.5, 21.0, 19.2, 17.4, 20.1, 18.8, 19.5]
        }
    })
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WeatherFetchOutcome {
    Live,
    Cached,
    StaleFallback,
    SyntheticFallback,
}

pub async fn get_or_refresh_weather(field: &Field) -> laravel::Result<WeatherCache> {
    get_or_refresh_weather_with_options(field, false).await
}

pub async fn get_or_refresh_weather_with_options(
    field: &Field,
    force_refresh: bool,
) -> laravel::Result<WeatherCache> {
    Ok(get_or_refresh_weather_with_outcome(field, force_refresh)
        .await?
        .0)
}

pub async fn get_or_refresh_weather_with_outcome(
    field: &Field,
    force_refresh: bool,
) -> laravel::Result<(WeatherCache, WeatherFetchOutcome)> {
    let config = laravel::config().section::<TaniscopeConfig>().clone();
    let now = laravel::now().timestamp();
    let ttl_seconds = config.weather_cache_ttl_minutes.max(1) * 60;

    let existing = WeatherCache::query()
        .filter(WeatherCache::field_id.eq(field.id))
        .first()
        .await?;

    if !force_refresh
        && let Some(ref cache) = existing
    {
        let elapsed_secs = now.as_second() - cache.fetched_at.as_second();
        if elapsed_secs < ttl_seconds {
            return Ok((cache.clone(), WeatherFetchOutcome::Cached));
        }
    }

    let lat_str = format!("{:.5}", field.centroid_lat);
    let lng_str = format!("{:.5}", field.centroid_lng);

    let fetched = client::get(&config.open_meteo_base_url)
        .query([
            ("latitude", lat_str.as_str()),
            ("longitude", lng_str.as_str()),
            (
                "daily",
                "temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max",
            ),
            ("timezone", "Asia/Jakarta"),
            ("forecast_days", "7"),
        ])
        .timeout(5.seconds())
        .await;

    let parsed_payload = match fetched {
        Ok(response) if response.status().is_success() => match response.json::<Value>() {
            Ok(json) if is_valid_daily_payload(&json) => Some(json),
            Ok(_) => {
                warn!(field_id = field.id, "Open-Meteo response missing daily payload; using fallback");
                None
            }
            Err(error) => {
                warn!(field_id = field.id, %error, "Failed to decode Open-Meteo JSON; using fallback");
                None
            }
        },
        Ok(response) => {
            warn!(
                field_id = field.id,
                status = %response.status(),
                "Open-Meteo returned non-success status; using fallback"
            );
            None
        }
        Err(error) => {
            warn!(field_id = field.id, %error, "Open-Meteo request failed; using fallback");
            None
        }
    };

    if let Some(mut payload) = parsed_payload {
        if let Some(obj) = payload.as_object_mut() {
            obj.insert("source".to_string(), Value::String("open-meteo".to_string()));
        }
        let (has_warning, warning_message) = evaluate_weather_warnings(&payload);
        let field_id = field.id;
        let saved = laravel::db::transaction(async |_| {
            crate::actions::scouting::lock_field_for_status_update(field_id).await?;
            let saved =
                upsert_weather_cache(field_id, payload, has_warning, warning_message, now).await?;
            crate::actions::scouting::recalculate_field_status(field_id).await?;
            Ok(saved)
        })
        .await?;
        return Ok((saved, WeatherFetchOutcome::Live));
    }

    if let Some(stale) = existing {
        return Ok((stale, WeatherFetchOutcome::StaleFallback));
    }

    let fallback = fallback_weather_payload(field.centroid_lat, field.centroid_lng);
    let saved = upsert_weather_cache(field.id, fallback, false, None, now).await?;
    Ok((saved, WeatherFetchOutcome::SyntheticFallback))
}

async fn upsert_weather_cache(
    field_id: u64,
    payload_json: Value,
    has_warning: bool,
    warning_message: Option<String>,
    fetched_at: laravel::time::Timestamp,
) -> laravel::Result<WeatherCache> {
    let rows = row!([WeatherCache {
        field_id: field_id,
        payload_json: payload_json,
        has_warning: has_warning,
        warning_message: warning_message,
        fetched_at: fetched_at,
    }]);

    WeatherCache::upsert(
        rows,
        [WeatherCache::field_id],
        (
            WeatherCache::payload_json,
            WeatherCache::has_warning,
            WeatherCache::warning_message,
            WeatherCache::fetched_at,
        ),
    )
    .await?;

    WeatherCache::query()
        .filter(WeatherCache::field_id.eq(field_id))
        .first_or_fail()
        .await
}

fn is_valid_daily_payload(payload: &Value) -> bool {
    let Some(daily) = payload.get("daily").and_then(Value::as_object) else {
        return false;
    };

    [
        "time",
        "temperature_2m_max",
        "temperature_2m_min",
        "precipitation_sum",
        "wind_gusts_10m_max",
    ]
    .iter()
    .all(|key| {
        daily
            .get(*key)
            .and_then(Value::as_array)
            .is_some_and(|items| !items.is_empty())
    })
}

fn f64_series(value: Option<&Value>) -> Vec<Option<f64>> {
    value
        .and_then(Value::as_array)
        .map(|items| items.iter().map(Value::as_f64).collect())
        .unwrap_or_default()
}
