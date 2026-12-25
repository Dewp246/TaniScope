use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::inertia::{self, props};
use laravel::model::create;
use laravel::prelude::*;

use crate::models::User;

#[laravel::input]
#[validate(anyone)]
pub struct RegisterInput {
    #[validate(required, max_length(150))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(150), unique(User::email))]
    pub email: String,
    #[validate(required, min_length(8))]
    pub password: Password,
    #[validate(same(password))]
    pub password_confirmation: Option<Password>,
    #[validate(max_length(150))]
    pub region: Option<String>,
}

pub async fn create(auth: Auth<User>) -> laravel::Result<Response> {
    if auth.user().await?.is_some() {
        return Ok(Redirect::to("/map").into_response());
    }

    Ok(inertia::render("Register", props! {}).into_response())
}

pub async fn store(
    auth: Auth<User>,
    Valid(form): Valid<RegisterInput>,
) -> laravel::Result<Redirect> {
    let region = form
        .region
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("Indonesia");

    let user = create!(User {
        name: form.name,
        email: form.email,
        password: &form.password,
        role: "petani",
        region: region,
    })
    .await?;

    auth.login(&user).await?;

    Ok(Redirect::to("/map"))
}
