use laravel::config::Section;
use laravel::inertia;
use laravel::prelude::*;

use crate::actions::demo_seed::seed_sample_dataset;
use crate::config::taniscope::TaniscopeConfig;
use crate::models::User;

pub async fn store(
    Authenticated(user): Authenticated<User>,
    config: Section<TaniscopeConfig>,
) -> laravel::Result<Redirect> {
    if !config.demo_enabled || !user.is_admin() {
        return Err(laravel::abort(403));
    }

    seed_sample_dataset(&user).await?;
    inertia::flash("success", "Data sampel demo TaniScope berhasil dimuat.")?;

    Ok(Redirect::back())
}
