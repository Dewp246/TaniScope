use laravel::auth::Auth;
use laravel::config::Section;
use laravel::prelude::*;

use crate::actions::demo_seed::seed_demo_users;
use crate::config::taniscope::TaniscopeConfig;
use crate::models::User;

#[laravel::input]
#[validate(anyone)]
pub struct DemoLoginInput {
    #[validate(required, one_of(["petani", "admin"]))]
    pub role: String,
}

pub async fn store(
    auth: Auth<User>,
    config: Section<TaniscopeConfig>,
    Valid(form): Valid<DemoLoginInput>,
) -> laravel::Result<Redirect> {
    if !config.demo_enabled {
        return Err(laravel::abort(403).into());
    }

    let users = seed_demo_users().await?;
    let target = if form.role == "admin" {
        &users.admin
    } else {
        &users.petani
    };

    auth.login(target).await?;

    Ok(Redirect::to("/map"))
}
