use laravel::inertia::{self, Page, props};

use crate::models::{Field, MarketPrice};

pub async fn index() -> laravel::Result<Page> {
    let fields = Field::query().order_by(Field::id.desc()).get().await?;
    let market_prices = MarketPrice::query()
        .order_by(MarketPrice::recorded_at.desc())
        .order_by(MarketPrice::id.desc())
        .get()
        .await?;

    Ok(inertia::render("Home", props! { fields, market_prices }))
}
