use laravel::config::Section;
use laravel::inertia;
use laravel::prelude::*;

use crate::actions::demo_seed::{reset_and_seed_sample_dataset, seed_sample_dataset};
use crate::config::taniscope::TaniscopeConfig;
use crate::models::{MarketPricePolicy, User};

#[laravel::input]
#[validate(authorize(MarketPricePolicy::manage))]
pub struct DemoSeedInput {
    pub reset: Option<bool>,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    config: Section<TaniscopeConfig>,
    Valid(form): Valid<DemoSeedInput>,
) -> laravel::Result<Redirect> {
    if !config.demo_enabled {
        return Err(laravel::abort(403));
    }

    if form.reset.unwrap_or(false) {
        reset_and_seed_sample_dataset(&user).await?;
        inertia::flash(
            "success",
            "Data sampel demo TaniScope berhasil direset dan dimuat ulang.",
        )?;
    } else {
        seed_sample_dataset(&user).await?;
        inertia::flash("success", "Data sampel demo TaniScope berhasil dimuat.")?;
    }

    Ok(Redirect::back())
}
