use std::collections::BTreeMap;

use serde::Serialize;
use serde_json::Value;

use crate::models::{Field, MarketPrice, ScoutingReport, User, WeatherCache};

#[derive(Debug, Clone, Serialize)]
pub struct DashboardKpi {
    pub total_area_ha: f64,
    pub total_fields: usize,
    pub critical_fields_count: usize,
    pub warning_fields_count: usize,
    pub healthy_fields_count: usize,
    pub total_estimated_yield_ton: f64,
    pub avg_farmer_price_per_kg: i32,
    pub open_scouting_count: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct RainfallPoint {
    pub date: String,
    pub precipitation_mm: f64,
}

pub struct DashboardData {
    pub kpi: DashboardKpi,
    pub fields: Vec<Field>,
    pub scouting_reports: Vec<ScoutingReport>,
    pub market_prices: Vec<MarketPrice>,
    pub rainfall_series: Vec<RainfallPoint>,
}

pub async fn build_dashboard_data(user: &User) -> laravel::Result<DashboardData> {
    let fields = if user.is_admin() {
        Field::query().order_by(Field::id.desc()).get().await?
    } else {
        Field::query()
            .filter(Field::user_id.eq(user.id))
            .order_by(Field::id.desc())
            .get()
            .await?
    };

    let field_ids: Vec<u64> = fields.iter().map(|field| field.id).collect();

    let (scouting_reports, weather_caches) = if field_ids.is_empty() {
        (Vec::new(), Vec::new())
    } else {
        let reports = ScoutingReport::query()
            .filter(ScoutingReport::field_id.is_in(field_ids.clone()))
            .order_by(ScoutingReport::id.desc())
            .get()
            .await?;
        let caches = WeatherCache::query()
            .filter(WeatherCache::field_id.is_in(field_ids))
            .get()
            .await?;
        (reports, caches)
    };

    let market_prices = MarketPrice::query()
        .order_by(MarketPrice::recorded_at.desc())
        .order_by(MarketPrice::id.desc())
        .get()
        .await?;

    let kpi = compute_kpi(&fields, &scouting_reports);
    let rainfall_series = compute_rainfall_series(&weather_caches);

    Ok(DashboardData {
        kpi,
        fields,
        scouting_reports,
        market_prices,
        rainfall_series,
    })
}

fn compute_kpi(fields: &[Field], scouting_reports: &[ScoutingReport]) -> DashboardKpi {
    let total_area_ha = round_2(fields.iter().map(|field| field.area_ha).sum());
    let total_estimated_yield_ton =
        round_2(fields.iter().map(|field| field.estimated_yield_ton).sum());

    let critical_fields_count = fields
        .iter()
        .filter(|field| field.status == "kritis")
        .count();
    let warning_fields_count = fields
        .iter()
        .filter(|field| field.status == "waspada")
        .count();
    let healthy_fields_count = fields
        .iter()
        .filter(|field| field.status == "sehat")
        .count();

    let priced: Vec<i64> = fields
        .iter()
        .filter(|field| field.farmer_price_per_kg > 0)
        .map(|field| i64::from(field.farmer_price_per_kg))
        .collect();

    let avg_farmer_price_per_kg = if priced.is_empty() {
        0
    } else {
        let sum: i64 = priced.iter().sum();
        ((sum as f64) / (priced.len() as f64)).round() as i32
    };

    let open_scouting_count = scouting_reports
        .iter()
        .filter(|report| report.status != "selesai")
        .count();

    DashboardKpi {
        total_area_ha,
        total_fields: fields.len(),
        critical_fields_count,
        warning_fields_count,
        healthy_fields_count,
        total_estimated_yield_ton,
        avg_farmer_price_per_kg,
        open_scouting_count,
    }
}

fn compute_rainfall_series(weather_caches: &[WeatherCache]) -> Vec<RainfallPoint> {
    let mut totals: BTreeMap<String, (f64, usize)> = BTreeMap::new();

    for cache in weather_caches {
        let Some(daily) = cache.payload_json.get("daily").and_then(Value::as_object) else {
            continue;
        };
        let Some(dates) = daily.get("time").and_then(Value::as_array) else {
            continue;
        };
        let Some(precip) = daily.get("precipitation_sum").and_then(Value::as_array) else {
            continue;
        };

        for (date_val, rain_val) in dates.iter().zip(precip.iter()) {
            let (Some(date), Some(rain)) = (date_val.as_str(), rain_val.as_f64()) else {
                continue;
            };
            if !rain.is_finite() {
                continue;
            }
            let entry = totals.entry(date.to_string()).or_insert((0.0, 0));
            entry.0 += rain;
            entry.1 += 1;
        }
    }

    totals
        .into_iter()
        .map(|(date, (sum, count))| RainfallPoint {
            date,
            precipitation_mm: round_1(sum / (count as f64)),
        })
        .collect()
}

fn round_1(value: f64) -> f64 {
    (value * 10.0).round() / 10.0
}

fn round_2(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}
