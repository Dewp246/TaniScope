use laravel::foundation::ApplicationBuilder;
use laravel::http::layer;
use laravel::{Application, inertia, model};
use tower_http::compression::CompressionLayer;

use crate::http::middleware::{HandleInertiaRequests, cache_static_assets};
use crate::models::User;
use crate::routes;

laravel::db::migrations!(fn migrations = "database/migrations");

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_migrations(migrations())
        .with_schema(laravel::db::schema!("database/schema"))
        .with_auth(|auth, _| {
            auth.session::<model::Users<User>>();
        })
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .api(routes::api::routes)
                .channels(routes::channels::routes)
                .health("/up");
        })
        .with_middleware(|middleware, config| {
            middleware
                .trust_proxies(["*"])
                .trust_hosts(trusted_hosts_for_app_url(&config.app.url))
                .append(layer(CompressionLayer::new()))
                .append(cache_static_assets);

            middleware.web(|web| {
                web.append(inertia::middleware(HandleInertiaRequests));
            });
        })
}

pub fn create() -> Application {
    configure().create()
}

pub fn trusted_hosts_for_app_url(app_url: &str) -> Vec<String> {
    let mut hosts = vec!["127.0.0.1".to_string(), "localhost".to_string()];

    let Some(host) = extract_host(app_url) else {
        return hosts;
    };

    if !hosts.contains(&host) {
        hosts.push(host.clone());
    }

    if host != "localhost" && host.parse::<std::net::IpAddr>().is_err() {
        let wildcard = format!("*.{host}");
        if !hosts.contains(&wildcard) {
            hosts.push(wildcard);
        }
    }

    hosts
}

fn extract_host(raw_url: &str) -> Option<String> {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() {
        return None;
    }

    let without_scheme = trimmed
        .split_once("://")
        .map_or(trimmed, |(_, rest)| rest);
    let authority = without_scheme
        .split(['/', '?', '#'])
        .next()
        .unwrap_or_default();
    let host_port = authority
        .rsplit_once('@')
        .map_or(authority, |(_, rest)| rest);

    let host = if let Some(rest) = host_port.strip_prefix('[') {
        rest.split(']').next().unwrap_or_default()
    } else {
        host_port.split(':').next().unwrap_or_default()
    };

    let normalized = host.trim().to_ascii_lowercase();
    (!normalized.is_empty()).then_some(normalized)
}
