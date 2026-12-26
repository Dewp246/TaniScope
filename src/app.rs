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

    let Some(parsed) = extract_host(app_url) else {
        return hosts;
    };

    match parsed {
        ParsedHost::Ip(ip_host) => {
            if !hosts.contains(&ip_host) {
                hosts.push(ip_host);
            }
        }
        ParsedHost::Domain(domain) => {
            if !hosts.contains(&domain) {
                hosts.push(domain.clone());
            }
            if domain != "localhost" {
                let wildcard = format!("*.{domain}");
                if !hosts.contains(&wildcard) {
                    hosts.push(wildcard);
                }
            }
        }
    }

    hosts
}

enum ParsedHost {
    Ip(String),
    Domain(String),
}

fn extract_host(raw_url: &str) -> Option<ParsedHost> {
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

    if let Some(rest) = host_port.strip_prefix('[') {
        let (addr, after_bracket) = rest.split_once(']')?;
        if let Some(port) = after_bracket.strip_prefix(':') {
            if port.is_empty() || !port.bytes().all(|b| b.is_ascii_digit()) {
                return None;
            }
        } else if !after_bracket.is_empty() {
            return None;
        }
        let ip: std::net::Ipv6Addr = addr.parse().ok()?;
        return Some(ParsedHost::Ip(format!("[{ip}]")));
    }

    let host = match host_port.split_once(':') {
        Some((h, port)) => {
            if !port.is_empty() && !port.bytes().all(|b| b.is_ascii_digit()) {
                return None;
            }
            h
        }
        None => host_port,
    };

    let normalized = host.trim_end_matches('.').to_ascii_lowercase();
    if normalized.is_empty() {
        return None;
    }

    if let Ok(ip) = normalized.parse::<std::net::Ipv4Addr>() {
        return Some(ParsedHost::Ip(ip.to_string()));
    }

    if is_valid_dns_hostname(&normalized) {
        Some(ParsedHost::Domain(normalized))
    } else {
        None
    }
}

fn is_valid_dns_hostname(host: &str) -> bool {
    if host.is_empty() || host.len() > 253 {
        return false;
    }

    host.split('.').all(|label| {
        !label.is_empty()
            && label.len() <= 63
            && !label.starts_with('-')
            && !label.ends_with('-')
            && label
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
    })
}
