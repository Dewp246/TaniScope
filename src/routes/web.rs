use laravel::auth::Authenticate;
use laravel::prelude::*;

use crate::http::handlers::{
    demo_sessions, field_scouting, field_weather, fields, home, map, registrations,
    scouting_statuses, sessions,
};

pub fn routes(route: &mut Router) {
    route.get("/", home::index);

    route.get("/login", sessions::create);
    route.post("/login", sessions::store);
    route.post("/login/demo", demo_sessions::store);
    route.get("/register", registrations::create);
    route.post("/register", registrations::store);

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
    });

    route.fallback(async || laravel::abort(404));
}
