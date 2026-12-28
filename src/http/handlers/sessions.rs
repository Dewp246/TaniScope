use laravel::auth::Auth;
use laravel::config::Section;
use laravel::hash::Password;
use laravel::inertia::{self, Inertia, props};
use laravel::prelude::*;
use laravel::rate_limit::Limit;

use crate::config::taniscope::TaniscopeConfig;
use crate::models::User;

#[laravel::input]
#[validate(anyone)]
pub struct LoginInput {
    #[transform(lowercase)]
    #[validate(required, email)]
    pub email: String,
    #[validate(required)]
    pub password: Password,
    #[serde(default)]
    pub remember: bool,
}

#[laravel::auth::page(login)]
pub async fn create(
    auth: Auth<User>,
    config: Section<TaniscopeConfig>,
) -> laravel::Result<Response> {
    if auth.user().await?.is_some() {
        return Ok(Redirect::to("/map").into_response());
    }

    let demo_enabled = config.demo_enabled;

    Ok(inertia::render("Login", props! { demo_enabled }).into_response())
}

pub async fn store(
    auth: Auth<User>,
    Valid(form): Valid<LoginInput>,
) -> laravel::Result<Redirect> {
    auth.attempt(&form.email, &form.password)
        .remember(form.remember)
        .throttle(Limit::per_minute(5))
        .await?;

    Ok(Redirect::to("/map"))
}

pub async fn destroy(auth: Auth<User>, inertia: Inertia) -> laravel::Result<Redirect> {
    auth.logout().await?;
    inertia.clear_history();

    Ok(Redirect::to("/"))
}
