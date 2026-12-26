use laravel::http::{HeaderValue, header};
use laravel::prelude::*;

use crate::services::readiness::check_database_readiness;

pub async fn show() -> Response {
    let report = check_database_readiness().await;
    let status = if report.ready {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    };

    let mut response = (status, Json(report)).into_response();
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));

    response
}
