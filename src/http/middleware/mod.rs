mod handle_inertia_requests;

use laravel::http::{Method, Next, header, middleware};
use laravel::prelude::*;

pub use handle_inertia_requests::HandleInertiaRequests;

#[middleware]
pub async fn cache_static_assets(request: Request, next: Next) -> Response {
    let is_static_build = matches!(*request.method(), Method::GET | Method::HEAD)
        && request.uri().path().starts_with("/build/assets/");

    let mut response = next.run(request).await;

    if is_static_build && response.status().is_success() {
        response.headers_mut().insert(
            header::CACHE_CONTROL,
            header::HeaderValue::from_static("public, max-age=31536000, immutable"),
        );
    }

    response
}
