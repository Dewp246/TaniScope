use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::actions::dashboard::build_dashboard_data;
use crate::models::User;

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let data = build_dashboard_data(&user).await?;

    Ok(inertia::render(
        "Dashboard",
        props! {
            kpi => data.kpi,
            fields => data.fields,
            scouting_reports => data.scouting_reports,
            market_prices => data.market_prices,
            rainfall_series => data.rainfall_series,
        },
    ))
}
