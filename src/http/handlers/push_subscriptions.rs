use laravel::model::{create, update};
use laravel::prelude::*;
use serde_json::json;

use crate::models::{PushSubscription, User};
use crate::services::web_push::{
    PushPayload, broadcast_active_weather_warnings, send_to_subscriptions,
};

#[laravel::input]
#[validate(authenticated)]
pub struct SubscribeInput {
    #[validate(required, max_length(2048))]
    pub endpoint: String,
    #[validate(required, max_length(512))]
    pub p256dh: String,
    #[validate(required, max_length(512))]
    pub auth: String,
    #[validate(max_length(512))]
    pub user_agent: Option<String>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UnsubscribeInput {
    #[validate(required, max_length(2048))]
    pub endpoint: String,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<SubscribeInput>,
) -> laravel::Result<Response> {
    let endpoint = form.endpoint.trim().to_string();
    if !endpoint.starts_with("https://") {
        return Ok((
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({
                "message": "Endpoint Web Push harus menggunakan HTTPS.",
                "errors": {
                    "endpoint": ["Endpoint Web Push harus diawali https://."]
                }
            })),
        )
            .into_response());
    }

    let p256dh = form.p256dh.trim().to_string();
    let auth = form.auth.trim().to_string();
    let user_agent = form
        .user_agent
        .map(|ua| ua.trim().to_string())
        .filter(|ua| !ua.is_empty());

    let existing = PushSubscription::query()
        .filter(PushSubscription::endpoint.eq(&endpoint))
        .first()
        .await?;

    if let Some(mut sub) = existing {
        update!(sub {
            user_id: user.id,
            p256dh: p256dh,
            auth: auth,
            user_agent: user_agent,
        })
        .await?;
    } else {
        create!(PushSubscription {
            user_id: user.id,
            endpoint: endpoint,
            p256dh: p256dh,
            auth: auth,
            user_agent: user_agent,
        })
        .await?;
    }

    Ok(Json(json!({ "subscribed": true })).into_response())
}

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<UnsubscribeInput>,
) -> laravel::Result<Response> {
    let endpoint = form.endpoint.trim().to_string();
    let existing = PushSubscription::query()
        .filter(PushSubscription::endpoint.eq(&endpoint))
        .filter(PushSubscription::user_id.eq(user.id))
        .first()
        .await?;

    if let Some(sub) = existing {
        sub.delete().await?;
    }

    Ok(Json(json!({ "subscribed": false })).into_response())
}

pub async fn test_push(Authenticated(user): Authenticated<User>) -> laravel::Result<Response> {
    let subscriptions = PushSubscription::query()
        .filter(PushSubscription::user_id.eq(user.id))
        .get()
        .await?;

    let summary = send_to_subscriptions(&subscriptions, &PushPayload::test_alert()).await;

    Ok(Json(json!({
        "sent": summary.sent,
        "failed": summary.failed,
        "removed": summary.removed,
        "configured": summary.configured,
        "subscriptions_count": subscriptions.len(),
    }))
    .into_response())
}

pub async fn broadcast_weather(
    Authenticated(user): Authenticated<User>,
) -> laravel::Result<Response> {
    if !user.is_admin() {
        return Err(laravel::abort(403));
    }

    let (alert_fields, summary) = broadcast_active_weather_warnings().await?;

    Ok(Json(json!({
        "alert_fields": alert_fields,
        "sent": summary.sent,
        "failed": summary.failed,
        "removed": summary.removed,
        "configured": summary.configured,
    }))
    .into_response())
}
