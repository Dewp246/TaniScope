use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;
use serde_json::json;

use crate::models::Field;

#[model(table = "weather_cache")]
pub struct WeatherCache {
    pub id: u64,
    pub field_id: u64,
    pub payload_json: serde_json::Value,
    #[default]
    pub has_warning: bool,
    pub warning_message: Option<String>,
    #[default]
    pub fetched_at: Timestamp,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub field: BelongsTo<Field>,
}

#[factory(WeatherCache)]
pub struct WeatherCacheFactory;

impl WeatherCacheFactory {
    fn definition(_fake: &mut Faker) -> impl IntoCreate<WeatherCache> {
        create!(WeatherCache {
            field: Field::factory(),
            payload_json: json!({
                "latitude": -6.3274,
                "longitude": 108.3215,
                "timezone": "Asia/Jakarta",
                "daily": {
                    "time": ["2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"],
                    "temperature_2m_max": [32.1, 31.4, 30.8, 31.9, 32.5, 33.0, 31.2],
                    "temperature_2m_min": [24.2, 23.9, 23.5, 24.0, 24.4, 24.6, 23.8],
                    "precipitation_sum": [12.4, 8.2, 18.0, 4.2, 0.0, 2.5, 8.1],
                    "wind_gusts_10m_max": [22.0, 20.5, 28.0, 19.5, 17.0, 18.2, 24.0]
                }
            }),
            has_warning: false,
            warning_message: None::<String>,
            fetched_at: laravel::now(),
        })
    }
}
