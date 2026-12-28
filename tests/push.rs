use app::models::{PushSubscription, User};
use laravel::testing::prelude::*;
use serde_json::{Value, json};

#[laravel::test]
async fn guest_cannot_access_push_endpoints(app: Application) -> laravel::Result<()> {
    let sub = app
        .post("/push/subscribe")
        .header("accept", "application/json")
        .json(&json!({
            "endpoint": "https://push.example.com/sub/1",
            "p256dh": "test-p256dh",
            "auth": "test-auth"
        }))
        .await;
    sub.assert_status(401);

    let test = app
        .post("/push/test")
        .header("accept", "application/json")
        .await;
    test.assert_status(401);

    let broadcast = app
        .post("/push/broadcast-weather")
        .header("accept", "application/json")
        .await;
    broadcast.assert_status(401);

    Ok(())
}

#[laravel::test]
async fn petani_can_subscribe_upsert_test_and_unsubscribe(app: Application) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;

    let first = app
        .post("/push/subscribe")
        .acting_as(&petani)
        .json(&json!({
            "endpoint": "https://fcm.googleapis.com/fcm/send/abc-123",
            "p256dh": "key-one",
            "auth": "auth-one",
            "user_agent": "TestBrowser/1.0"
        }))
        .await;
    first.assert_status(200);
    let body: Value = first.json();
    assert_eq!(body["subscribed"], true);

    // Upsert same endpoint should not create a duplicate row
    let second = app
        .post("/push/subscribe")
        .acting_as(&petani)
        .json(&json!({
            "endpoint": "https://fcm.googleapis.com/fcm/send/abc-123",
            "p256dh": "key-two",
            "auth": "auth-two"
        }))
        .await;
    second.assert_status(200);

    let subs = PushSubscription::query()
        .filter(PushSubscription::user_id.eq(petani.id))
        .get()
        .await?;
    assert_eq!(subs.len(), 1);
    assert_eq!(subs[0].p256dh, "key-two");
    assert_eq!(subs[0].auth, "auth-two");

    // Non-HTTPS endpoint should be rejected with 422
    let bad = app
        .post("/push/subscribe")
        .acting_as(&petani)
        .json(&json!({
            "endpoint": "http://insecure.example.com/sub",
            "p256dh": "key-bad",
            "auth": "auth-bad"
        }))
        .await;
    bad.assert_status(422);

    // Test endpoint succeeds even without VAPID keys configured
    let test_res = app.post("/push/test").acting_as(&petani).await;
    test_res.assert_status(200);
    let test_body: Value = test_res.json();
    assert_eq!(test_body["subscriptions_count"], 1);

    // Unsubscribe removes the row
    let del = app
        .delete("/push/subscribe")
        .acting_as(&petani)
        .json(&json!({
            "endpoint": "https://fcm.googleapis.com/fcm/send/abc-123"
        }))
        .await;
    del.assert_status(200);
    let del_body: Value = del.json();
    assert_eq!(del_body["subscribed"], false);

    let remaining = PushSubscription::query()
        .filter(PushSubscription::user_id.eq(petani.id))
        .get()
        .await?;
    assert!(remaining.is_empty());

    Ok(())
}

#[laravel::test]
async fn only_admin_can_broadcast_weather_push(app: Application) -> laravel::Result<()> {
    let petani = User::factory().petani().create().await?;
    let admin = User::factory().admin().create().await?;

    app.post("/push/broadcast-weather")
        .acting_as(&petani)
        .await
        .assert_status(403);

    let ok = app
        .post("/push/broadcast-weather")
        .acting_as(&admin)
        .await;
    ok.assert_status(200);

    let body: Value = ok.json();
    assert!(body.get("alert_fields").is_some());
    assert!(body.get("sent").is_some());

    Ok(())
}
