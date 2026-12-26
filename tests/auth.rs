use app::models::User;
use laravel::testing::prelude::*;
use serde_json::{Value, json};

#[laravel::test]
async fn login_page_renders_with_demo_enabled_and_redirects_authenticated_users(
    app: Application,
) -> laravel::Result<()> {
    let login_page = app.get("/login").await.assert_ok().assert_inertia();
    login_page
        .component("Login")
        .equals("demo_enabled", true)
        .equals("auth.user", Value::Null);

    app.get("/register")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Register");

    let petani = User::factory().petani().create().await?;
    app.get("/login")
        .acting_as(&petani)
        .await
        .assert_redirect_to("/map");

    Ok(())
}

#[laravel::test]
async fn users_can_register_with_optional_region_and_optional_password_confirmation(
    app: Application,
) -> laravel::Result<()> {
    app.post("/register")
        .form([
            ("name", "Budi Santoso"),
            ("email", "budi@taniscope.id"),
            ("password", "secret123"),
        ])
        .await
        .assert_redirect_to("/map");

    let created = User::query()
        .filter(User::email.eq("budi@taniscope.id"))
        .first_or_fail()
        .await?;

    assert_eq!(created.role, "petani");
    assert_eq!(created.region, "Indonesia");

    app.post("/register")
        .json(json!({
            "name": "Siti Aminah",
            "email": "siti@taniscope.id",
            "password": "secret123",
            "password_confirmation": "different123",
            "region": "Subang"
        }))
        .await
        .assert_status(422);

    app.assert_database_missing("users", json!({ "email": "siti@taniscope.id" }))
        .await;

    Ok(())
}

#[laravel::test]
async fn users_can_login_and_logout(app: Application) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;

    app.post("/login")
        .json(json!({
            "email": petani.email,
            "password": "wrong-password"
        }))
        .await
        .assert_status(422);

    app.post("/login")
        .form([("email", petani.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/map");

    app.get("/")
        .acting_as(&petani)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("auth.user.email", &petani.email)
        .equals("auth.user.role", "petani");

    app.post("/logout")
        .acting_as(&petani)
        .await
        .assert_redirect_to("/");

    Ok(())
}

#[laravel::test]
async fn quick_demo_login_works_for_guests_and_allows_switching_roles(
    app: Application,
) -> laravel::Result<()> {
    app.post("/login/demo")
        .json(json!({ "role": "petani" }))
        .await
        .assert_redirect_to("/map");

    let demo_petani = User::query()
        .filter(User::email.eq("petani@taniscope.id"))
        .first_or_fail()
        .await?;
    assert_eq!(demo_petani.role, "petani");

    app.post("/login/demo")
        .acting_as(&demo_petani)
        .json(json!({ "role": "admin" }))
        .await
        .assert_redirect_to("/dashboard");

    let demo_admin = User::query()
        .filter(User::email.eq("admin@taniscope.id"))
        .first_or_fail()
        .await?;
    assert_eq!(demo_admin.role, "admin");

    Ok(())
}

#[tokio::test]
async fn quick_demo_login_returns_403_when_demo_disabled() {
    let app = app::testing::configure()
        .with_env("DEMO_ENABLED", "false")
        .create();

    app.post("/login/demo")
        .json(json!({ "role": "petani" }))
        .await
        .assert_status(403);
}

#[laravel::test]
async fn static_build_assets_receive_immutable_cache_headers(
    app: Application,
) -> laravel::Result<()> {
    let asset_name = std::fs::read_dir("public/build/assets")?
        .filter_map(Result::ok)
        .find(|entry| entry.file_type().is_ok_and(|ft| ft.is_file()))
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .expect("expected a built asset in public/build/assets");

    let response = app.get(format!("/build/assets/{asset_name}")).await;
    response.assert_ok();
    response.assert_header("cache-control", "public, max-age=31536000, immutable");

    Ok(())
}

#[laravel::test]
async fn registration_and_login_normalize_uppercase_emails(app: Application) -> laravel::Result<()> {
    app.post("/register")
        .form([
            ("name", "Budi Mobile"),
            ("email", "Budi.Mobile@TaniScope.ID"),
            ("password", "secret123"),
        ])
        .await
        .assert_redirect_to("/map");

    let saved = User::query()
        .filter(User::email.eq("budi.mobile@taniscope.id"))
        .first_or_fail()
        .await?;
    assert_eq!(saved.email, "budi.mobile@taniscope.id");

    app.post("/login")
        .form([("email", "BUDI.MOBILE@TANISCOPE.ID"), ("password", "secret123")])
        .await
        .assert_redirect_to("/map");

    Ok(())
}
