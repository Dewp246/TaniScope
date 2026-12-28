use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::actions::fields::latest_market_prices_per_pair;
use crate::models::{Field, ScoutingReport, User};

#[laravel::auth::page(home)]
pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let fields = if user.is_admin() {
        Field::query().order_by(Field::id.desc()).get().await?
    } else {
        Field::query()
            .filter(Field::user_id.eq(user.id))
            .order_by(Field::id.desc())
            .get()
            .await?
    };

    let field_ids: Vec<u64> = fields.iter().map(|field| field.id).collect();
    let scouting_reports = if field_ids.is_empty() {
        Vec::new()
    } else {
        ScoutingReport::query()
            .filter(ScoutingReport::field_id.is_in(field_ids))
            .order_by(ScoutingReport::id.desc())
            .get()
            .await?
    };

    let market_prices = latest_market_prices_per_pair().await?;

    Ok(inertia::render(
        "Map",
        props! { fields, scouting_reports, market_prices },
    ))
}
