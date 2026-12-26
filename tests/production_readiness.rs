use std::fs;
use std::path::Path;

use laravel::testing::prelude::*;

#[test]
fn trusted_hosts_helper_extracts_app_host_subdomain_and_loopback() {
    let hosts = app::trusted_hosts_for_app_url("https://taniscope.example.com:8443/path");
    assert!(hosts.contains(&"taniscope.example.com".to_string()));
    assert!(hosts.contains(&"*.taniscope.example.com".to_string()));
    assert!(hosts.contains(&"127.0.0.1".to_string()));
    assert!(hosts.contains(&"localhost".to_string()));

    let local_hosts = app::trusted_hosts_for_app_url("http://127.0.0.1:8000");
    assert!(local_hosts.contains(&"127.0.0.1".to_string()));
    assert!(local_hosts.contains(&"localhost".to_string()));
    assert!(!local_hosts.iter().any(|h| h.starts_with("*.")));

    let empty_hosts = app::trusted_hosts_for_app_url("");
    assert!(empty_hosts.contains(&"127.0.0.1".to_string()));
    assert!(empty_hosts.contains(&"localhost".to_string()));
    assert!(!empty_hosts.iter().any(|h| h.starts_with("*.")));

    let ipv6_hosts = app::trusted_hosts_for_app_url("http://[::1]:8000");
    assert!(ipv6_hosts.contains(&"[::1]".to_string()));
    assert!(!ipv6_hosts.contains(&"::1".to_string()));
    assert!(!ipv6_hosts.iter().any(|h| h.starts_with("*.")));

    for bad_url in [
        "*",
        "https://*",
        "https://*.taniscope.example.com",
        "http://[broken",
        "https://not a url",
        "https://bad..example.com",
    ] {
        let hosts = app::trusted_hosts_for_app_url(bad_url);
        assert_eq!(
            hosts,
            vec!["127.0.0.1".to_string(), "localhost".to_string()],
            "malformed/wildcard APP_URL `{bad_url}` must fall back safely to loopback hosts only"
        );
    }
}

#[tokio::test]
async fn production_trust_hosts_allows_loopback_healthcheck_and_app_url_while_rejecting_untrusted_host()
{
    let app = app::configure()
        .for_testing(env!("CARGO_MANIFEST_DIR"))
        .with_envs([
            ("APP_ENV", "production"),
            ("APP_URL", "https://taniscope.example.com"),
            ("APP_DEBUG", "false"),
            ("SESSION_DRIVER", "memory"),
            ("CACHE_STORE", "memory"),
        ])
        .create();

    app.get("/up")
        .header("Host", "127.0.0.1:8000")
        .await
        .assert_ok();

    app.get("/api/version")
        .header("Host", "127.0.0.1:8000")
        .await
        .assert_ok();

    app.get("/api/version")
        .header("Host", "taniscope.example.com")
        .await
        .assert_ok();

    app.get("/api/version")
        .header("Host", "sub.taniscope.example.com")
        .await
        .assert_ok();

    app.get("/api/version")
        .header("Host", "evil.example")
        .await
        .assert_status(400);
}

#[laravel::test]
async fn static_cache_header_applies_only_to_build_assets_not_manifest(
    app: Application,
) -> laravel::Result<()> {
    let assets_dir = Path::new("public/build/assets");
    let asset_name = fs::read_dir(assets_dir)
        .ok()
        .and_then(|mut entries| {
            entries.find_map(|entry| {
                let entry = entry.ok()?;
                entry.file_type().ok()?.is_file().then(|| {
                    entry.file_name().to_string_lossy().into_owned()
                })
            })
        })
        .expect("expected at least one built asset in public/build/assets");

    let asset_response = app.get(format!("/build/assets/{asset_name}")).await;
    asset_response.assert_ok();
    asset_response.assert_header("cache-control", "public, max-age=31536000, immutable");

    let manifest_response = app.get("/build/manifest.json").await;
    manifest_response.assert_ok();
    let cache_control = manifest_response
        .header("cache-control")
        .unwrap_or_default();
    assert!(
        !cache_control.contains("immutable"),
        "manifest.json must not be cached with immutable, got: {cache_control}"
    );

    Ok(())
}

#[laravel::test]
async fn public_and_demo_endpoints_enforce_rate_limits(
    app: Application,
) -> laravel::Result<()> {
    let admin = app::models::User::factory().admin().create().await?;

    for _ in 0..5 {
        app.post("/demo/seed")
            .acting_as(&admin)
            .await
            .assert_redirect();
    }

    app.post("/demo/seed")
        .acting_as(&admin)
        .await
        .assert_status(429);

    for _ in 0..10 {
        app.post("/register")
            .json(serde_json::json!({ "email": "not-an-email" }))
            .await
            .assert_status(422);
    }

    app.post("/register")
        .json(serde_json::json!({ "email": "not-an-email" }))
        .await
        .assert_status(429);

    Ok(())
}
