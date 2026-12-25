use laravel::auth::Authenticate;
use laravel::prelude::*;

use crate::http::handlers::{demo_sessions, registrations, sessions, welcome};

pub fn routes(route: &mut Router) {
    route.get("/", welcome::show);

    route.get("/login", sessions::create);
    route.post("/login", sessions::store);
    route.post("/login/demo", demo_sessions::store);
    route.get("/register", registrations::create);
    route.post("/register", registrations::store);

    route.middleware(Authenticate).group(|route| {
        route.post("/logout", sessions::destroy);
    });

    route.fallback(async || laravel::abort(404));
}
