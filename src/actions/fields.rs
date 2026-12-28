use std::collections::HashSet;

use serde_json::{Map, Value, json};

use crate::models::MarketPrice;

pub fn validate_and_round_geojson(value: &Value) -> Result<Value, String> {
    let obj = value
        .as_object()
        .ok_or_else(|| "GeoJSON harus berupa objek Polygon atau Feature.".to_string())?;

    let geo_type = obj.get("type").and_then(Value::as_str).unwrap_or_default();

    match geo_type {
        "Polygon" => normalize_polygon(obj),
        "Feature" => {
            let geometry = obj
                .get("geometry")
                .and_then(Value::as_object)
                .ok_or_else(|| "GeoJSON Feature harus memiliki geometry Polygon.".to_string())?;

            if geometry.get("type").and_then(Value::as_str) != Some("Polygon") {
                return Err("GeoJSON Feature geometry harus bertipe Polygon.".to_string());
            }

            let mut feature = obj.clone();
            feature.insert("geometry".to_string(), normalize_polygon(geometry)?);
            Ok(Value::Object(feature))
        }
        _ => Err("GeoJSON harus bertipe Polygon atau Feature berisi Polygon.".to_string()),
    }
}

pub async fn latest_market_prices_per_pair() -> laravel::Result<Vec<MarketPrice>> {
    let all = MarketPrice::query()
        .order_by(MarketPrice::recorded_at.desc())
        .order_by(MarketPrice::id.desc())
        .get()
        .await?;

    let mut seen: HashSet<(String, String)> = HashSet::new();
    let mut deduped = Vec::new();

    for price in all {
        let key = (price.commodity.clone(), price.region.clone());
        if seen.insert(key) {
            deduped.push(price);
        }
    }

    Ok(deduped)
}

fn normalize_polygon(obj: &Map<String, Value>) -> Result<Value, String> {
    let rings = obj
        .get("coordinates")
        .and_then(Value::as_array)
        .filter(|rings| !rings.is_empty())
        .ok_or_else(|| "GeoJSON Polygon harus memiliki minimal 1 ring koordinat.".to_string())?;

    let mut normalized_rings = Vec::with_capacity(rings.len());

    for ring in rings {
        let points = ring
            .as_array()
            .filter(|pts| pts.len() >= 4)
            .ok_or_else(|| "Ring poligon harus memiliki minimal 4 titik koordinat.".to_string())?;

        let mut normalized_points = Vec::with_capacity(points.len());

        for point in points {
            let coords = point
                .as_array()
                .filter(|pair| pair.len() >= 2)
                .ok_or_else(|| "Setiap titik poligon harus berupa [lng, lat].".to_string())?;

            let lng = coords[0]
                .as_f64()
                .filter(|v| v.is_finite() && (-180.0..=180.0).contains(v))
                .ok_or_else(|| "Nilai longitude harus berada di antara -180 dan 180.".to_string())?;

            let lat = coords[1]
                .as_f64()
                .filter(|v| v.is_finite() && (-90.0..=90.0).contains(v))
                .ok_or_else(|| "Nilai latitude harus berada di antara -90 dan 90.".to_string())?;

            normalized_points.push((round_5(lng), round_5(lat)));
        }

        let first = normalized_points[0];
        let last = *normalized_points.last().expect("ring has >= 4 points");
        if (first.0 - last.0).abs() > 1e-6 || (first.1 - last.1).abs() > 1e-6 {
            return Err(
                "Ring poligon GeoJSON harus tertutup (titik awal dan akhir sama).".to_string(),
            );
        }

        let json_points: Vec<Value> = normalized_points
            .into_iter()
            .map(|(lng, lat)| json!([lng, lat]))
            .collect();
        normalized_rings.push(Value::Array(json_points));
    }

    Ok(json!({
        "type": "Polygon",
        "coordinates": normalized_rings,
    }))
}

fn round_5(value: f64) -> f64 {
    (value * 100_000.0).round() / 100_000.0
}
