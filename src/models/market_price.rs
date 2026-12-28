use laravel::auth::policy;
use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::models::User;

#[model]
pub struct MarketPrice {
    pub id: u64,
    pub commodity: String,
    pub region: String,
    pub avg_farmer_price: i32,
    pub market_price: i32,
    pub het_price: i32,
    #[default]
    pub stock_status: String,
    pub updated_by: Option<u64>,
    #[default]
    pub recorded_at: Timestamp,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to(foreign_key = "updated_by")]
    pub updated_by_user: BelongsTo<Option<User>>,
}

pub struct MarketPricePolicy;

#[policy]
impl MarketPricePolicy {
    pub fn manage(user: &User) -> bool {
        user.is_admin()
    }
}

#[factory(MarketPrice)]
pub struct MarketPriceFactory;

impl MarketPriceFactory {
    fn definition(_fake: &mut Faker) -> impl IntoCreate<MarketPrice> {
        create!(MarketPrice {
            commodity: "Padi",
            region: "Indramayu",
            avg_farmer_price: 6800,
            market_price: 12500,
            het_price: 12500,
            stock_status: "surplus",
            recorded_at: laravel::now(),
        })
    }
}
