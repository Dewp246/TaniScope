use laravel::auth::Authenticate;
use laravel::http::middleware::Throttle;
use laravel::prelude::*;

use crate::http::handlers::{
    dashboard, demo_seeds, demo_sessions, field_scouting, field_weather, fields, home, map,
    market_prices, push_subscriptions, readiness, registrations, scouting_statuses, sessions,
};

pub fn routes(route: &mut Router) {
    route.get("/", home::index);
    route.get("/ready", readiness::show);

    route.get("/login", sessions::create);
    route.post("/login", sessions::store);
    route
        .post("/login/demo", demo_sessions::store)
        .middleware(Throttle::per_minute(20));
    route.get("/register", registrations::create);
    route
        .post("/register", registrations::store)
        .middleware(Throttle::per_minute(10));

    route.middleware(Authenticate).group(|route| {
        route.post("/logout", sessions::destroy);
        route.get("/map", map::index);
        route.post("/fields", fields::store);
        route.put("/fields/{field}", fields::update);
        route.delete("/fields/{field}", fields::destroy);
        route.get("/fields/{field}/weather", field_weather::show);
        route.post("/fields/{field}/scouting", field_scouting::store);
        route.patch(
            "/scouting/{scouting_report}/status",
            scouting_statuses::update,
        );
        route.get("/dashboard", dashboard::index);
        route
            .post("/demo/seed", demo_seeds::store)
            .middleware(Throttle::per_minute(5));
        route.get("/prices", market_prices::index);
        route.post("/prices", market_prices::store);
        route.put("/prices/{market_price}", market_prices::update);
        route.delete("/prices/{market_price}", market_prices::destroy);
        route.post("/push/subscribe", push_subscriptions::store);
        route.delete("/push/subscribe", push_subscriptions::destroy);
        route
            .post("/push/test", push_subscriptions::test_push)
            .middleware(Throttle::per_minute(6));
        route
            .post(
                "/push/broadcast-weather",
                push_subscriptions::broadcast_weather,
            )
            .middleware(Throttle::per_minute(5));
    });

    route.fallback(async || laravel::abort(404));
}
