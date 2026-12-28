use app::models::{MarketPrice, User};
use laravel::testing::prelude::*;
use serde_json::json;

#[laravel::test]
async fn admin_can_crud_market_prices_and_changes_reflect_on_home(
    app: Application,
) -> laravel::Result<()> {
    let admin = User::factory().admin().create().await?;

    let page = app
        .get("/prices")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia();
    page.component("Prices").has_count("market_prices", 0);

    app.post("/prices")
        .acting_as(&admin)
        .json(json!({
            "commodity": "Padi",
            "region": "Indramayu",
            "avg_farmer_price": 6800,
            "market_price": 12500,
            "het_price": 12500,
            "stock_status": "surplus"
        }))
        .await
        .assert_redirect_to("/prices");

    let created = MarketPrice::query()
        .filter(MarketPrice::region.eq("Indramayu"))
        .first_or_fail()
        .await?;
    assert_eq!(created.updated_by, Some(admin.id));
    assert_eq!(created.market_price, 12500);

    app.travel(2.hours());

    app.put(format!("/prices/{}", created.id))
        .acting_as(&admin)
        .json(json!({
            "commodity": "Padi",
            "region": "Indramayu",
            "avg_farmer_price": 7000,
            "market_price": 13500,
            "het_price": 12500,
            "stock_status": "defisit"
        }))
        .await
        .assert_redirect_to("/prices");

    let updated = MarketPrice::find_or_fail(created.id).await?;
    assert_eq!(updated.market_price, 13500);
    assert_eq!(updated.stock_status, "defisit");
    assert!(updated.recorded_at > created.recorded_at);

    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .equals("market_prices.0.market_price", 13500);

    app.delete(format!("/prices/{}", created.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/prices");

    app.assert_model_missing(&created).await;

    Ok(())
}

#[laravel::test]
async fn petani_is_forbidden_from_prices_management(app: Application) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let price = MarketPrice::factory().create().await?;

    app.get("/prices")
        .acting_as(&petani)
        .await
        .assert_status(403);

    app.post("/prices")
        .acting_as(&petani)
        .json(json!({
            "commodity": "Cabai",
            "region": "Garut",
            "avg_farmer_price": 24000,
            "market_price": 45000,
            "het_price": 40000,
            "stock_status": "defisit"
        }))
        .await
        .assert_status(403);

    app.put(format!("/prices/{}", price.id))
        .acting_as(&petani)
        .json(json!({
            "commodity": "Padi",
            "region": "Indramayu",
            "avg_farmer_price": 6800,
            "market_price": 12000,
            "het_price": 12500,
            "stock_status": "aman"
        }))
        .await
        .assert_status(403);

    app.post("/prices")
        .acting_as(&petani)
        .json(json!({
            "commodity": "Invalid",
            "market_price": -5
        }))
        .await
        .assert_status(403);

    app.put(format!("/prices/{}", price.id))
        .acting_as(&petani)
        .json(json!({
            "commodity": "Invalid",
            "market_price": -5
        }))
        .await
        .assert_status(403);

    app.delete(format!("/prices/{}", price.id))
        .acting_as(&petani)
        .await
        .assert_status(403);

    Ok(())
}
