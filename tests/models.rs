use app::models::{
    Field, FieldPolicy, MarketPrice, MarketPricePolicy, ScoutingReport, ScoutingReportPolicy, User,
    WeatherCache,
};
use laravel::testing::prelude::*;

#[laravel::test]
async fn migrations_enforce_schema_and_relationships(app: Application) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let admin = User::factory().admin().create().await?;

    let field = Field::factory().for_(Field::user, &petani).create().await?;
    let report = ScoutingReport::factory()
        .for_(ScoutingReport::field, &field)
        .for_(ScoutingReport::user, &petani)
        .create()
        .await?;
    let weather = WeatherCache::factory()
        .for_(WeatherCache::field, &field)
        .create()
        .await?;
    let price = MarketPrice::factory()
        .for_(MarketPrice::updated_by_user, &admin)
        .create()
        .await?;

    let loaded = Field::query()
        .filter(Field::id.eq(field.id))
        .with((Field::user, Field::scouting_reports, Field::weather_cache))
        .first_or_fail()
        .await?;

    assert_eq!(loaded.user.id, petani.id);
    assert_eq!(loaded.scouting_reports.len(), 1);
    assert_eq!(loaded.scouting_reports[0].id, report.id);
    assert_eq!(loaded.weather_cache.id, weather.id);
    assert_eq!(price.updated_by, Some(admin.id));

    field.delete().await?;

    app.assert_model_missing(&report).await;
    app.assert_model_missing(&weather).await;
    app.assert_model_exists(&price).await;

    Ok(())
}

#[laravel::test]
async fn field_and_resource_policies_enforce_rbac(_app: Application) -> laravel::Result<()> {
    let petani_a = User::factory().petani().create().await?;
    let petani_b = User::factory().petani().create().await?;
    let admin = User::factory().admin().create().await?;
    let field = Field::factory()
        .for_(Field::user, &petani_a)
        .create()
        .await?;

    assert!(FieldPolicy::view(&petani_a, &field));
    assert!(FieldPolicy::update(&petani_a, &field));
    assert!(FieldPolicy::delete(&petani_a, &field));

    assert!(!FieldPolicy::view(&petani_b, &field));
    assert!(!FieldPolicy::update(&petani_b, &field));
    assert!(!FieldPolicy::delete(&petani_b, &field));

    assert!(FieldPolicy::view(&admin, &field));
    assert!(FieldPolicy::update(&admin, &field));
    assert!(FieldPolicy::delete(&admin, &field));

    assert!(ScoutingReportPolicy::create(&petani_a, &field));
    assert!(!ScoutingReportPolicy::create(&petani_b, &field));
    assert!(ScoutingReportPolicy::create(&admin, &field));

    assert!(!ScoutingReportPolicy::update_status(&petani_a));
    assert!(ScoutingReportPolicy::update_status(&admin));

    assert!(!MarketPricePolicy::manage(&petani_a));
    assert!(MarketPricePolicy::manage(&admin));

    Ok(())
}

#[laravel::test]
async fn user_info_omits_secrets(_app: Application) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let value = serde_json::to_value(petani.to_user_info())?;
    let obj = value.as_object().expect("UserInfo serializes as object");

    assert_eq!(obj.len(), 5);
    assert_eq!(obj["id"], petani.id);
    assert_eq!(obj["name"], petani.name);
    assert_eq!(obj["email"], petani.email);
    assert_eq!(obj["role"], "petani");
    assert_eq!(obj["region"], petani.region);
    assert!(!obj.contains_key("password"));
    assert!(!obj.contains_key("remember_token"));

    Ok(())
}
