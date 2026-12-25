use laravel::model::create;

use crate::config::taniscope::TaniscopeConfig;
use crate::models::User;

pub struct DemoUsers {
    pub petani: User,
    pub petani_two: User,
    pub admin: User,
}

pub async fn seed_demo_users() -> laravel::Result<DemoUsers> {
    let config = laravel::config().section::<TaniscopeConfig>().clone();

    let petani = find_or_create_user(
        "Pak Slamet (Poktan Indramayu)",
        &config.demo_petani_email,
        &config.demo_petani_password,
        "petani",
        "Indramayu",
    )
    .await?;

    let petani_two = find_or_create_user(
        "Poktan Makmur Subang",
        "poktan2@taniscope.id",
        &config.demo_petani_password,
        "petani",
        "Subang",
    )
    .await?;

    let admin = find_or_create_user(
        "Penyuluh Dinas Pertanian",
        &config.demo_admin_email,
        &config.demo_admin_password,
        "admin",
        "Jawa Barat",
    )
    .await?;

    Ok(DemoUsers {
        petani,
        petani_two,
        admin,
    })
}

async fn find_or_create_user(
    name: &str,
    email: &str,
    password: &str,
    role: &str,
    region: &str,
) -> laravel::Result<User> {
    if let Some(existing) = User::query().filter(User::email.eq(email)).first().await? {
        return Ok(existing);
    }

    let user = create!(User {
        name: name,
        email: email,
        email_verified_at: laravel::now(),
        password: password,
        role: role,
        region: region,
    })
    .await?;

    Ok(user)
}
