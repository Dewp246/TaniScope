use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;

use crate::models::{MarketPrice, MarketPricePolicy, User};

#[laravel::input]
#[validate(authenticated)]
pub struct MarketPriceInput {
    #[validate(required, one_of(["Padi", "Jagung", "Cabai", "Bawang Merah"]))]
    pub commodity: String,
    #[validate(required, max_length(150))]
    pub region: String,
    #[validate(required, min_value(0))]
    pub avg_farmer_price: i32,
    #[validate(required, min_value(0))]
    pub market_price: i32,
    #[validate(required, min_value(0))]
    pub het_price: i32,
    #[validate(required, one_of(["surplus", "aman", "defisit"]))]
    pub stock_status: String,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(MarketPricePolicy::manage, ()).await?;

    let market_prices = MarketPrice::query()
        .order_by(MarketPrice::recorded_at.desc())
        .order_by(MarketPrice::id.desc())
        .get()
        .await?;

    Ok(inertia::render("Prices", props! { market_prices }))
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<MarketPriceInput>,
) -> laravel::Result<Redirect> {
    user.authorize(MarketPricePolicy::manage, ()).await?;

    create!(MarketPrice {
        commodity: form.commodity,
        region: form.region,
        avg_farmer_price: form.avg_farmer_price,
        market_price: form.market_price,
        het_price: form.het_price,
        stock_status: form.stock_status,
        updated_by: Some(user.id),
        recorded_at: laravel::now(),
    })
    .await?;

    inertia::flash("success", "Harga pasar & HET berhasil ditambahkan.")?;

    Ok(Redirect::to("/prices"))
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    mut market_price: MarketPrice,
    Valid(form): Valid<MarketPriceInput>,
) -> laravel::Result<Redirect> {
    user.authorize(MarketPricePolicy::manage, ()).await?;

    update!(market_price {
        commodity: form.commodity,
        region: form.region,
        avg_farmer_price: form.avg_farmer_price,
        market_price: form.market_price,
        het_price: form.het_price,
        stock_status: form.stock_status,
        updated_by: Some(user.id),
        recorded_at: laravel::now(),
    })
    .await?;

    inertia::flash("success", "Harga pasar & HET berhasil diperbarui.")?;

    Ok(Redirect::to("/prices"))
}

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    market_price: MarketPrice,
) -> laravel::Result<Redirect> {
    user.authorize(MarketPricePolicy::manage, ()).await?;
    market_price.delete().await?;

    inertia::flash("success", "Entri harga pasar berhasil dihapus.")?;

    Ok(Redirect::to("/prices"))
}
