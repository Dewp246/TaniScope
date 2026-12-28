use std::collections::{HashMap, HashSet};

use base64ct::{Base64UrlUnpadded, Encoding as _};
use laravel::http::client;
use laravel::time::ToSpan;
use serde::Serialize;
use tracing::warn;
use web_push_native::jwt_simple::algorithms::ES256KeyPair;
use web_push_native::p256::PublicKey;
use web_push_native::{Auth, WebPushBuilder};

use crate::config::taniscope::TaniscopeConfig;
use crate::models::{Field, PushSubscription, User, WeatherCache};

#[derive(Debug, Clone, Serialize)]
pub struct PushPayload {
    pub title: String,
    pub body: String,
    pub url: String,
    pub tag: String,
    pub icon: String,
    pub badge: String,
}

impl PushPayload {
    pub fn weather_warning(field: &Field, warning_message: &str) -> Self {
        Self {
            title: format!("Peringatan Cuaca: {}", field.name),
            body: format!(
                "{} ({}) — {}",
                field.region, field.commodity, warning_message
            ),
            url: "/map".to_string(),
            tag: format!("weather-field-{}", field.id),
            icon: "/favicon.png".to_string(),
            badge: "/favicon.png".to_string(),
        }
    }

    pub fn test_alert() -> Self {
        Self {
            title: "Peringatan Cuaca TaniScope".to_string(),
            body: "Tes notifikasi aktif! Peringatan hujan lebat & cuaca ekstrem akan muncul otomatis di perangkat ini."
                .to_string(),
            url: "/map".to_string(),
            tag: "taniscope-push-test".to_string(),
            icon: "/favicon.png".to_string(),
            badge: "/favicon.png".to_string(),
        }
    }
}

#[derive(Debug, Clone, Copy, Default, Serialize)]
pub struct PushDispatchSummary {
    pub sent: usize,
    pub failed: usize,
    pub removed: usize,
    pub configured: bool,
}

impl PushDispatchSummary {
    pub fn merge(&mut self, other: Self) {
        self.sent += other.sent;
        self.failed += other.failed;
        self.removed += other.removed;
        self.configured = self.configured || other.configured;
    }
}

pub async fn send_to_subscriptions(
    subscriptions: &[PushSubscription],
    payload: &PushPayload,
) -> PushDispatchSummary {
    let config = laravel::config().section::<TaniscopeConfig>().clone();
    if !config.is_web_push_configured() {
        return PushDispatchSummary {
            configured: false,
            ..Default::default()
        };
    }

    let mut summary = PushDispatchSummary {
        configured: true,
        ..Default::default()
    };

    if subscriptions.is_empty() {
        return summary;
    }

    let private_key_bytes = match Base64UrlUnpadded::decode_vec(config.vapid_private_key.trim()) {
        Ok(bytes) => bytes,
        Err(error) => {
            warn!(%error, "Invalid base64url VAPID_PRIVATE_KEY");
            summary.failed = subscriptions.len();
            return summary;
        }
    };

    let key_pair = match ES256KeyPair::from_bytes(&private_key_bytes) {
        Ok(kp) => kp,
        Err(error) => {
            warn!(%error, "Invalid ES256 VAPID_PRIVATE_KEY bytes");
            summary.failed = subscriptions.len();
            return summary;
        }
    };

    let body_bytes = match serde_json::to_vec(payload) {
        Ok(bytes) => bytes,
        Err(error) => {
            warn!(%error, "Failed to serialize Web Push payload");
            summary.failed = subscriptions.len();
            return summary;
        }
    };

    let subject = config.vapid_subject.trim();
    let effective_subject = if subject.is_empty() {
        "mailto:admin@taniscope.me"
    } else {
        subject
    };

    for sub in subscriptions {
        let endpoint_uri = match sub.endpoint.parse() {
            Ok(uri) => uri,
            Err(error) => {
                warn!(%error, sub_id = sub.id, "Invalid push subscription endpoint URI");
                summary.failed += 1;
                continue;
            }
        };

        let p256dh_bytes = match Base64UrlUnpadded::decode_vec(sub.p256dh.trim()) {
            Ok(bytes) => bytes,
            Err(error) => {
                warn!(%error, sub_id = sub.id, "Invalid push subscription p256dh base64url");
                summary.failed += 1;
                continue;
            }
        };

        let public_key = match PublicKey::from_sec1_bytes(&p256dh_bytes) {
            Ok(pk) => pk,
            Err(error) => {
                warn!(%error, sub_id = sub.id, "Invalid push subscription p256dh public key");
                summary.failed += 1;
                continue;
            }
        };

        let auth_bytes = match Base64UrlUnpadded::decode_vec(sub.auth.trim()) {
            Ok(bytes) => bytes,
            Err(error) => {
                warn!(%error, sub_id = sub.id, "Invalid push subscription auth base64url");
                summary.failed += 1;
                continue;
            }
        };

        let auth_arr: [u8; 16] = match auth_bytes.try_into() {
            Ok(arr) => arr,
            Err(_) => {
                warn!(sub_id = sub.id, "Invalid push subscription auth length (expected 16 bytes)");
                summary.failed += 1;
                continue;
            }
        };
        let auth = Auth::from(auth_arr);

        let built = match WebPushBuilder::new(endpoint_uri, public_key, auth)
            .with_vapid(&key_pair, effective_subject)
            .build(body_bytes.clone())
        {
            Ok(req) => req,
            Err(error) => {
                warn!(%error, sub_id = sub.id, "Failed to encrypt Web Push payload");
                summary.failed += 1;
                continue;
            }
        };

        let (parts, encrypted_body) = built.into_parts();
        let mut request = client::post(&sub.endpoint).body(encrypted_body, "application/octet-stream");
        let mut has_ttl = false;

        for (name, value) in &parts.headers {
            let lower = name.as_str().to_ascii_lowercase();
            if lower == "content-length" || lower == "host" {
                continue;
            }
            if lower == "ttl" {
                has_ttl = true;
            }
            if let Ok(val_str) = value.to_str() {
                request = request.header(name.as_str(), val_str);
            }
        }
        if !has_ttl {
            request = request.header("TTL", "3600");
        }

        match request.timeout(8.seconds()).await {
            Ok(response) if response.status().is_success() => {
                summary.sent += 1;
            }
            Ok(response) if response.status() == 404 || response.status() == 410 => {
                if let Err(del_err) = PushSubscription::query()
                    .filter(PushSubscription::id.eq(sub.id))
                    .delete()
                    .await
                {
                    warn!(%del_err, sub_id = sub.id, "Failed to remove stale push subscription");
                }
                summary.removed += 1;
            }
            Ok(response) => {
                warn!(
                    sub_id = sub.id,
                    status = %response.status(),
                    "Push service returned non-success status"
                );
                summary.failed += 1;
            }
            Err(error) => {
                warn!(%error, sub_id = sub.id, "Failed to deliver Web Push request");
                summary.failed += 1;
            }
        }
    }

    summary
}

pub async fn notify_weather_warning(
    field: &Field,
    warning_message: &str,
) -> laravel::Result<PushDispatchSummary> {
    let config = laravel::config().section::<TaniscopeConfig>().clone();
    if !config.is_web_push_configured() {
        return Ok(PushDispatchSummary {
            configured: false,
            ..Default::default()
        });
    }

    let mut recipient_ids: HashSet<u64> = HashSet::new();
    recipient_ids.insert(field.user_id);

    let admins = User::query()
        .filter(User::role.eq("admin"))
        .get()
        .await?;
    for admin in admins {
        recipient_ids.insert(admin.id);
    }

    let all_subs = PushSubscription::query().get().await?;
    let target_subs: Vec<PushSubscription> = all_subs
        .into_iter()
        .filter(|sub| recipient_ids.contains(&sub.user_id))
        .collect();

    let payload = PushPayload::weather_warning(field, warning_message);
    Ok(send_to_subscriptions(&target_subs, &payload).await)
}

pub async fn broadcast_active_weather_warnings() -> laravel::Result<(usize, PushDispatchSummary)> {
    let config = laravel::config().section::<TaniscopeConfig>().clone();
    if !config.is_web_push_configured() {
        return Ok((
            0,
            PushDispatchSummary {
                configured: false,
                ..Default::default()
            },
        ));
    }

    let warning_caches = WeatherCache::query()
        .filter(WeatherCache::has_warning.eq(true))
        .get()
        .await?;

    if warning_caches.is_empty() {
        return Ok((
            0,
            PushDispatchSummary {
                configured: true,
                ..Default::default()
            },
        ));
    }

    let fields = Field::query().get().await?;
    let field_map: HashMap<u64, Field> = fields.into_iter().map(|f| (f.id, f)).collect();

    let mut alert_fields = 0usize;
    let mut total = PushDispatchSummary {
        configured: true,
        ..Default::default()
    };

    for cache in &warning_caches {
        let Some(field) = field_map.get(&cache.field_id) else {
            continue;
        };
        let message = cache
            .warning_message
            .as_deref()
            .filter(|m| !m.trim().is_empty())
            .unwrap_or("Terdeteksi potensi cuaca ekstrem pada prakiraan 7 hari.");
        let summary = notify_weather_warning(field, message).await?;
        total.merge(summary);
        alert_fields += 1;
    }

    Ok((alert_fields, total))
}
