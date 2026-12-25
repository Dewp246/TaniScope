use laravel::auth::policy;
use laravel::model::{BelongsTo, Faker, HasMany, HasOne, IntoCreate, create, factory, model};
use laravel::time::Timestamp;
use laravel::time::civil::Date;
use serde_json::json;

use crate::models::{ScoutingReport, User, WeatherCache};

#[model]
pub struct Field {
    pub id: u64,
    pub user_id: u64,
    pub name: String,
    pub region: String,
    pub commodity: String,
    pub planting_date: Date,
    pub estimated_harvest_date: Date,
    pub area_ha: f64,
    #[default]
    pub estimated_yield_ton: f64,
    #[default]
    pub farmer_price_per_kg: i32,
    #[default]
    pub status: String,
    pub geojson: serde_json::Value,
    pub centroid_lat: f64,
    pub centroid_lng: f64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub user: BelongsTo<User>,
    #[has_many]
    pub scouting_reports: HasMany<ScoutingReport>,
    #[has_one]
    pub weather_cache: HasOne<WeatherCache>,
}

pub struct FieldPolicy;

#[policy]
impl FieldPolicy {
    pub fn view(user: &User, field: &Field) -> bool {
        user.is_admin() || user.id == field.user_id
    }

    pub fn create(_user: &User) -> bool {
        true
    }

    pub fn update(user: &User, field: &Field) -> bool {
        user.is_admin() || user.id == field.user_id
    }

    pub fn delete(user: &User, field: &Field) -> bool {
        user.is_admin() || user.id == field.user_id
    }
}

#[factory(Field)]
pub struct FieldFactory;

impl FieldFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Field> {
        let planting: Date = "2026-10-15".parse().expect("valid date literal");
        let harvest: Date = "2027-01-20".parse().expect("valid date literal");
        create!(Field {
            user: User::factory().petani(),
            name: format!("Blok Sawah {}", fake.word()),
            region: "Kec. Jatibarang, Indramayu",
            commodity: "Padi",
            planting_date: planting,
            estimated_harvest_date: harvest,
            area_ha: 2.45,
            estimated_yield_ton: 13.48,
            farmer_price_per_kg: 6800,
            status: "sehat",
            geojson: json!({
                "type": "Polygon",
                "coordinates": [[
                    [108.3201, -6.3264],
                    [108.3228, -6.3262],
                    [108.3230, -6.3285],
                    [108.3202, -6.3286],
                    [108.3201, -6.3264]
                ]]
            }),
            centroid_lat: -6.3274,
            centroid_lng: 108.3215,
        })
    }
}
