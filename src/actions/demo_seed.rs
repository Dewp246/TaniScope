use std::collections::HashMap;
use std::path::{Path, PathBuf};

use laravel::model::create;
use laravel::time::ToSpan;
use laravel::time::civil::Date;
use serde::Deserialize;
use serde_json::{Value, json};
use tracing::warn;

use crate::actions::fields::validate_and_round_geojson;
use crate::actions::scouting::{recalculate_field_status, recommendation_for};
use crate::config::taniscope::TaniscopeConfig;
use crate::models::{Field, MarketPrice, ScoutingReport, User, WeatherCache};
use crate::services::open_meteo::{evaluate_weather_warnings, fallback_weather_payload};

pub struct DemoUsers {
    pub petani: User,
    pub petani_two: User,
    pub admin: User,
}

#[derive(Debug, Clone, Default)]
pub struct SeedSummary {
    pub fields_created: usize,
    pub scouting_reports_created: usize,
    pub weather_caches_created: usize,
    pub market_prices_created: usize,
}

#[derive(Debug, Clone, Deserialize)]
struct SeedFieldRow {
    #[serde(default)]
    id: Option<u64>,
    #[serde(default)]
    user_id: Option<u64>,
    #[serde(default)]
    owner_email: Option<String>,
    name: String,
    region: String,
    commodity: String,
    planting_date: String,
    estimated_harvest_date: String,
    area_ha: f64,
    estimated_yield_ton: f64,
    farmer_price_per_kg: i32,
    geojson: Value,
    centroid_lat: f64,
    centroid_lng: f64,
}

#[derive(Debug, Clone, Deserialize)]
struct SeedMarketPriceRow {
    commodity: String,
    region: String,
    avg_farmer_price: i32,
    market_price: i32,
    het_price: i32,
    stock_status: String,
}

#[derive(Debug, Clone, Deserialize)]
struct SeedScoutingRow {
    field_id: u64,
    lat: f64,
    lng: f64,
    issue_type: String,
    severity: String,
    #[serde(default)]
    notes: String,
    #[serde(default)]
    recommendation: Option<String>,
    #[serde(default)]
    status: Option<String>,
}

impl SeedFieldRow {
    fn is_valid(&self) -> bool {
        let name = self.name.trim();
        let region = self.region.trim();
        !name.is_empty()
            && name.chars().count() <= 150
            && !region.is_empty()
            && region.chars().count() <= 150
            && matches!(
                self.commodity.as_str(),
                "Padi" | "Jagung" | "Cabai" | "Bawang Merah"
            )
            && self.area_ha.is_finite()
            && self.centroid_lat.is_finite()
            && (-90.0..=90.0).contains(&self.centroid_lat)
            && self.centroid_lng.is_finite()
            && (-180.0..=180.0).contains(&self.centroid_lng)
    }
}

impl SeedMarketPriceRow {
    fn is_valid(&self) -> bool {
        let region = self.region.trim();
        !region.is_empty()
            && region.chars().count() <= 150
            && matches!(
                self.commodity.as_str(),
                "Padi" | "Jagung" | "Cabai" | "Bawang Merah"
            )
            && matches!(self.stock_status.as_str(), "surplus" | "aman" | "defisit")
    }
}

impl SeedScoutingRow {
    fn is_valid(&self) -> bool {
        self.lat.is_finite()
            && (-90.0..=90.0).contains(&self.lat)
            && self.lng.is_finite()
            && (-180.0..=180.0).contains(&self.lng)
            && matches!(
                self.issue_type.as_str(),
                "hama" | "genangan" | "kekeringan" | "penyakit"
            )
            && matches!(self.severity.as_str(), "rendah" | "sedang" | "tinggi")
            && self.notes.chars().count() <= 2000
            && self
                .status
                .as_deref()
                .is_none_or(|status| matches!(status, "open" | "ditindaklanjuti" | "selesai"))
    }
}

pub async fn seed_demo_users() -> laravel::Result<DemoUsers> {
    let config = laravel::config().section::<TaniscopeConfig>().clone();

    let petani = find_or_create_user(
        "Pak Slamet (Poktan Indramayu)",
        &config.demo_petani_email,
        &config.demo_petani_password,
        "petani",
        "Indramayu",
    )
    .await?;

    let petani_two = find_or_create_user(
        "Poktan Makmur Subang",
        "poktan2@taniscope.id",
        &config.demo_petani_password,
        "petani",
        "Subang",
    )
    .await?;

    let admin = find_or_create_user(
        "Penyuluh Dinas Pertanian",
        &config.demo_admin_email,
        &config.demo_admin_password,
        "admin",
        "Jawa Barat",
    )
    .await?;

    Ok(DemoUsers {
        petani,
        petani_two,
        admin,
    })
}

pub async fn seed_sample_dataset(admin: &User) -> laravel::Result<SeedSummary> {
    seed_sample_dataset_from_dir(admin, Path::new("database/data")).await
}

pub async fn reset_and_seed_sample_dataset(admin: &User) -> laravel::Result<SeedSummary> {
    reset_and_seed_sample_dataset_from_dir(admin, Path::new("database/data")).await
}

pub async fn reset_and_seed_sample_dataset_from_dir(
    admin: &User,
    data_dir: &Path,
) -> laravel::Result<SeedSummary> {
    laravel::db::transaction(async |_| {
        Field::query().delete().await?;
        MarketPrice::query().delete().await?;
        seed_sample_dataset_from_dir(admin, data_dir).await
    })
    .await
}

pub async fn seed_sample_dataset_from_dir(
    admin: &User,
    data_dir: &Path,
) -> laravel::Result<SeedSummary> {
    let users = seed_demo_users().await?;
    let mut summary = SeedSummary::default();

    let field_rows = load_first_existing_json_or_fallback::<SeedFieldRow, _, _>(
        &[
            data_dir.join("fields_sample.json"),
            data_dir.join("fields.json"),
        ],
        SeedFieldRow::is_valid,
        builtin_sample_fields,
    );
    let price_rows = load_first_existing_json_or_fallback::<SeedMarketPriceRow, _, _>(
        &[
            data_dir.join("market_prices_sample.json"),
            data_dir.join("market_prices.json"),
        ],
        SeedMarketPriceRow::is_valid,
        builtin_sample_market_prices,
    );

    let mut seeded_fields: Vec<(u64, Field)> = Vec::with_capacity(field_rows.len());
    let mut sample_field_map: HashMap<u64, Field> = HashMap::with_capacity(field_rows.len());

    for (idx, row) in field_rows.into_iter().enumerate() {
        let sample_id = row.id.unwrap_or((idx + 1) as u64);
        let owner = match row.owner_email.as_deref() {
            Some("poktan2@taniscope.id") => &users.petani_two,
            Some(email) if email == users.admin.email => &users.admin,
            Some(_) => &users.petani,
            None => match row.user_id {
                Some(1) => &users.petani,
                Some(_) => &users.petani_two,
                None if idx >= 7 => &users.petani_two,
                None => &users.petani,
            },
        };

        let existing = Field::query()
            .filter(Field::user_id.eq(owner.id) & Field::name.eq(&row.name))
            .first()
            .await?;

        let field = if let Some(found) = existing {
            found
        } else {
            let planting: Date = row
                .planting_date
                .parse()
                .unwrap_or_else(|_| "2026-10-15".parse().expect("valid fallback date"));
            let harvest: Date = row
                .estimated_harvest_date
                .parse()
                .unwrap_or_else(|_| "2027-01-20".parse().expect("valid fallback date"));
            let geojson = validate_and_round_geojson(&row.geojson)
                .unwrap_or_else(|_| rect_polygon(row.centroid_lng, row.centroid_lat, 0.0022));

            let created = create!(Field {
                user_id: owner.id,
                name: row.name,
                region: row.region,
                commodity: row.commodity,
                planting_date: planting,
                estimated_harvest_date: harvest,
                area_ha: row.area_ha.max(0.1),
                estimated_yield_ton: row.estimated_yield_ton.max(0.0),
                farmer_price_per_kg: row.farmer_price_per_kg.max(0),
                status: "sehat",
                geojson: geojson,
                centroid_lat: row.centroid_lat,
                centroid_lng: row.centroid_lng,
            })
            .await?;

            summary.fields_created += 1;
            created
        };

        sample_field_map.insert(sample_id, field.clone());
        seeded_fields.push((sample_id, field));
    }

    let wind_warning_idx = if seeded_fields.len() >= 10 { 9 } else { 8 };
    for (idx, (_, field)) in seeded_fields.iter().enumerate() {
        let existing_cache = WeatherCache::query()
            .filter(WeatherCache::field_id.eq(field.id))
            .first()
            .await?;

        if existing_cache.is_none() {
            let payload = if idx == 1 {
                warning_flood_payload(field.centroid_lat, field.centroid_lng)
            } else if idx == wind_warning_idx {
                warning_wind_payload(field.centroid_lat, field.centroid_lng)
            } else {
                fallback_weather_payload(field.centroid_lat, field.centroid_lng)
            };
            let (has_warning, warning_message) = evaluate_weather_warnings(&payload);

            create!(WeatherCache {
                field_id: field.id,
                payload_json: payload,
                has_warning: has_warning,
                warning_message: warning_message,
                fetched_at: laravel::now(),
            })
            .await?;

            summary.weather_caches_created += 1;
        }
    }

    let scouting_rows = load_first_existing_json_or_fallback::<SeedScoutingRow, _, _>(
        &[data_dir.join("scouting_reports_sample.json")],
        SeedScoutingRow::is_valid,
        || builtin_scouting_rows(&seeded_fields),
    );

    for row in scouting_rows {
        let Some(field) = sample_field_map.get(&row.field_id) else {
            continue;
        };

        let pin_lat = round_5(row.lat);
        let pin_lng = round_5(row.lng);

        let exists = ScoutingReport::query()
            .filter(
                ScoutingReport::field_id.eq(field.id)
                    & ScoutingReport::issue_type.eq(&row.issue_type)
                    & ScoutingReport::lat.eq(pin_lat)
                    & ScoutingReport::lng.eq(pin_lng),
            )
            .exists()
            .await?;

        if !exists {
            let recommendation = row
                .recommendation
                .as_deref()
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .map(str::to_string)
                .unwrap_or_else(|| recommendation_for(&row.issue_type, &row.severity).to_string());
            let status = row.status.as_deref().unwrap_or("open");

            create!(ScoutingReport {
                field_id: field.id,
                user_id: field.user_id,
                lat: pin_lat,
                lng: pin_lng,
                issue_type: row.issue_type,
                severity: row.severity,
                notes: row.notes,
                recommendation: recommendation,
                status: status,
            })
            .await?;
            summary.scouting_reports_created += 1;
        }
    }

    for (_, field) in &seeded_fields {
        recalculate_field_status(field.id).await?;
    }

    for row in price_rows {
        let exists = MarketPrice::query()
            .filter(MarketPrice::commodity.eq(&row.commodity) & MarketPrice::region.eq(&row.region))
            .exists()
            .await?;

        if !exists {
            create!(MarketPrice {
                commodity: row.commodity,
                region: row.region,
                avg_farmer_price: row.avg_farmer_price.max(0),
                market_price: row.market_price.max(0),
                het_price: row.het_price.max(0),
                stock_status: row.stock_status,
                updated_by: Some(admin.id),
                recorded_at: laravel::now(),
            })
            .await?;
            summary.market_prices_created += 1;
        }
    }

    Ok(summary)
}

async fn find_or_create_user(
    name: &str,
    email: &str,
    password: &str,
    role: &str,
    region: &str,
) -> laravel::Result<User> {
    if let Some(existing) = User::query().filter(User::email.eq(email)).first().await? {
        return Ok(existing);
    }

    let user = create!(User {
        name: name,
        email: email,
        email_verified_at: laravel::now(),
        password: password,
        role: role,
        region: region,
    })
    .await?;

    Ok(user)
}

fn load_first_existing_json_or_fallback<T, V, F>(
    paths: &[PathBuf],
    is_valid: V,
    fallback: F,
) -> Vec<T>
where
    T: for<'de> Deserialize<'de>,
    V: Fn(&T) -> bool,
    F: FnOnce() -> Vec<T>,
{
    let Some(path) = paths.iter().find(|candidate| candidate.exists()) else {
        return fallback();
    };

    match std::fs::read_to_string(path) {
        Ok(content) if !content.trim().is_empty() => match serde_json::from_str::<Vec<T>>(&content)
        {
            Ok(rows) if !rows.is_empty() && rows.iter().all(is_valid) => rows,
            Ok(rows) if rows.is_empty() => {
                warn!(path = %path.display(), "Seed JSON file is empty; using built-in dataset");
                fallback()
            }
            Ok(_) => {
                warn!(path = %path.display(), "Seed JSON file contains invalid enum or length values; using built-in dataset");
                fallback()
            }
            Err(error) => {
                warn!(path = %path.display(), %error, "Malformed seed JSON file; using built-in dataset");
                fallback()
            }
        },
        Ok(_) => fallback(),
        Err(error) => {
            warn!(path = %path.display(), %error, "Unable to read seed JSON file; using built-in dataset");
            fallback()
        }
    }
}

fn builtin_scouting_rows(seeded_fields: &[(u64, Field)]) -> Vec<SeedScoutingRow> {
    let specs = [
        (
            0usize,
            "hama",
            "tinggi",
            "Serangan wereng batang coklat di sisi timur petak.",
            "open",
        ),
        (
            1usize,
            "genangan",
            "sedang",
            "Saluran tersier meluap setelah hujan deras semalam.",
            "ditindaklanjuti",
        ),
        (
            2usize,
            "penyakit",
            "rendah",
            "Bercak daun ringan ditemukan pada beberapa rumpun tepi.",
            "open",
        ),
        (
            3usize,
            "kekeringan",
            "sedang",
            "Tanah retak halus di bagian hulu blok, perlu giliran irigasi.",
            "open",
        ),
        (
            7usize,
            "hama",
            "tinggi",
            "Ulat grayak menyerang daun muda pada blok jagung utara.",
            "ditindaklanjuti",
        ),
        (
            8usize,
            "genangan",
            "sedang",
            "Genangan 15 cm di petak bawah mendekati jalur pembuangan.",
            "open",
        ),
    ];

    specs
        .into_iter()
        .filter_map(|(field_idx, issue_type, severity, notes, status)| {
            let (sample_id, field) = seeded_fields.get(field_idx)?;
            Some(SeedScoutingRow {
                field_id: *sample_id,
                lat: round_5(field.centroid_lat + 0.0003),
                lng: round_5(field.centroid_lng + 0.0003),
                issue_type: issue_type.to_string(),
                severity: severity.to_string(),
                notes: notes.to_string(),
                recommendation: None,
                status: Some(status.to_string()),
            })
        })
        .collect()
}

fn builtin_sample_fields() -> Vec<SeedFieldRow> {
    let entries = [
        (
            "petani@taniscope.id",
            "Blok Sawah Melati A1",
            "Kec. Jatibarang, Indramayu",
            "Padi",
            "2026-10-10",
            "2027-01-18",
            2.45,
            13.48,
            6800,
            -6.3274,
            108.3215,
        ),
        (
            "petani@taniscope.id",
            "Blok Sawah Cimanuk B2",
            "Kec. Lohbener, Indramayu",
            "Padi",
            "2026-10-18",
            "2027-01-25",
            3.10,
            17.05,
            6700,
            -6.3485,
            108.2890,
        ),
        (
            "petani@taniscope.id",
            "Kebun Cabai Mekarsari C1",
            "Kec. Cisurupan, Garut",
            "Cabai",
            "2026-10-05",
            "2027-01-10",
            1.20,
            9.60,
            26500,
            -7.2890,
            107.7850,
        ),
        (
            "petani@taniscope.id",
            "Lahan Bawang Merah Wanasari D1",
            "Kec. Wanasari, Brebes",
            "Bawang Merah",
            "2026-11-01",
            "2027-01-12",
            1.85,
            17.58,
            22000,
            -6.8712,
            109.0245,
        ),
        (
            "petani@taniscope.id",
            "Blok Jagung Harapan E1",
            "Kec. Gabuswetan, Indramayu",
            "Jagung",
            "2026-10-22",
            "2027-02-02",
            2.80,
            16.80,
            5400,
            -6.4120,
            108.0950,
        ),
        (
            "petani@taniscope.id",
            "Blok Sawah Tirta A2",
            "Kec. Jatibarang, Indramayu",
            "Padi",
            "2026-10-25",
            "2027-02-05",
            2.15,
            11.83,
            6900,
            -6.3320,
            108.3340,
        ),
        (
            "petani@taniscope.id",
            "Kebun Cabai Cikajang C2",
            "Kec. Cikajang, Garut",
            "Cabai",
            "2026-10-28",
            "2027-01-30",
            1.40,
            11.20,
            27000,
            -7.3520,
            107.7980,
        ),
        (
            "poktan2@taniscope.id",
            "Blok Jagung Subang Utara F1",
            "Kec. Pamanukan, Subang",
            "Jagung",
            "2026-10-12",
            "2027-01-22",
            3.40,
            20.40,
            5300,
            -6.2860,
            107.8180,
        ),
        (
            "poktan2@taniscope.id",
            "Blok Sawah Pantura G1",
            "Kec. Pusakanagara, Subang",
            "Padi",
            "2026-10-15",
            "2027-01-24",
            4.20,
            23.10,
            6650,
            -6.2710,
            107.8820,
        ),
        (
            "poktan2@taniscope.id",
            "Lahan Bawang Losari H1",
            "Kec. Losari, Brebes",
            "Bawang Merah",
            "2026-11-05",
            "2027-01-16",
            1.60,
            15.20,
            21500,
            -6.8420,
            108.8120,
        ),
        (
            "poktan2@taniscope.id",
            "Blok Sawah Ciasem G2",
            "Kec. Ciasem, Subang",
            "Padi",
            "2026-10-20",
            "2027-01-28",
            2.95,
            16.23,
            6750,
            -6.3140,
            107.6940,
        ),
        (
            "poktan2@taniscope.id",
            "Kebun Cabai Pagaden C3",
            "Kec. Pagaden, Subang",
            "Cabai",
            "2026-10-30",
            "2027-02-01",
            1.10,
            8.80,
            25800,
            -6.4490,
            107.8110,
        ),
    ];

    entries
        .into_iter()
        .map(
            |(
                owner_email,
                name,
                region,
                commodity,
                planting_date,
                estimated_harvest_date,
                area_ha,
                estimated_yield_ton,
                farmer_price_per_kg,
                centroid_lat,
                centroid_lng,
            )| SeedFieldRow {
                id: None,
                user_id: None,
                owner_email: Some(owner_email.to_string()),
                name: name.to_string(),
                region: region.to_string(),
                commodity: commodity.to_string(),
                planting_date: planting_date.to_string(),
                estimated_harvest_date: estimated_harvest_date.to_string(),
                area_ha,
                estimated_yield_ton,
                farmer_price_per_kg,
                geojson: rect_polygon(centroid_lng, centroid_lat, 0.0020),
                centroid_lat,
                centroid_lng,
            },
        )
        .collect()
}

fn builtin_sample_market_prices() -> Vec<SeedMarketPriceRow> {
    vec![
        SeedMarketPriceRow {
            commodity: "Padi".to_string(),
            region: "Indramayu".to_string(),
            avg_farmer_price: 6800,
            market_price: 12200,
            het_price: 12500,
            stock_status: "surplus".to_string(),
        },
        SeedMarketPriceRow {
            commodity: "Padi".to_string(),
            region: "Subang".to_string(),
            avg_farmer_price: 6700,
            market_price: 12400,
            het_price: 12500,
            stock_status: "surplus".to_string(),
        },
        SeedMarketPriceRow {
            commodity: "Jagung".to_string(),
            region: "Indramayu".to_string(),
            avg_farmer_price: 5400,
            market_price: 7800,
            het_price: 8000,
            stock_status: "aman".to_string(),
        },
        SeedMarketPriceRow {
            commodity: "Jagung".to_string(),
            region: "Subang".to_string(),
            avg_farmer_price: 5300,
            market_price: 8400,
            het_price: 8000,
            stock_status: "defisit".to_string(),
        },
        SeedMarketPriceRow {
            commodity: "Cabai".to_string(),
            region: "Garut".to_string(),
            avg_farmer_price: 26800,
            market_price: 46500,
            het_price: 42000,
            stock_status: "defisit".to_string(),
        },
        SeedMarketPriceRow {
            commodity: "Cabai".to_string(),
            region: "Subang".to_string(),
            avg_farmer_price: 25800,
            market_price: 41000,
            het_price: 42000,
            stock_status: "aman".to_string(),
        },
        SeedMarketPriceRow {
            commodity: "Bawang Merah".to_string(),
            region: "Brebes".to_string(),
            avg_farmer_price: 21800,
            market_price: 36000,
            het_price: 38000,
            stock_status: "surplus".to_string(),
        },
        SeedMarketPriceRow {
            commodity: "Bawang Merah".to_string(),
            region: "Indramayu".to_string(),
            avg_farmer_price: 22500,
            market_price: 39500,
            het_price: 38000,
            stock_status: "defisit".to_string(),
        },
    ]
}

fn rect_polygon(center_lng: f64, center_lat: f64, half_size: f64) -> Value {
    let min_lng = round_5(center_lng - half_size);
    let max_lng = round_5(center_lng + half_size);
    let min_lat = round_5(center_lat - half_size);
    let max_lat = round_5(center_lat + half_size);

    json!({
        "type": "Polygon",
        "coordinates": [[
            [min_lng, max_lat],
            [max_lng, max_lat],
            [max_lng, min_lat],
            [min_lng, min_lat],
            [min_lng, max_lat]
        ]]
    })
}

fn warning_flood_payload(lat: f64, lng: f64) -> Value {
    let dates = next_7_dates();
    json!({
        "source": "fallback",
        "latitude": lat,
        "longitude": lng,
        "timezone": "Asia/Jakarta",
        "daily": {
            "time": dates,
            "temperature_2m_max": [30.5, 29.8, 30.2, 31.1, 31.4, 31.0, 31.2],
            "temperature_2m_min": [23.8, 23.4, 23.5, 24.0, 24.1, 23.9, 23.8],
            "precipitation_sum": [18.2, 62.5, 34.0, 12.1, 6.4, 4.2, 9.0],
            "wind_gusts_10m_max": [24.0, 35.0, 29.5, 21.0, 19.0, 18.0, 20.5]
        }
    })
}

fn warning_wind_payload(lat: f64, lng: f64) -> Value {
    let dates = next_7_dates();
    json!({
        "source": "fallback",
        "latitude": lat,
        "longitude": lng,
        "timezone": "Asia/Jakarta",
        "daily": {
            "time": dates,
            "temperature_2m_max": [31.0, 30.6, 30.9, 31.5, 32.0, 31.8, 31.3],
            "temperature_2m_min": [24.0, 23.9, 23.7, 24.2, 24.3, 24.1, 23.9],
            "precipitation_sum": [14.0, 28.5, 21.0, 9.0, 5.2, 6.0, 8.4],
            "wind_gusts_10m_max": [28.0, 46.2, 34.0, 22.0, 20.0, 19.5, 23.0]
        }
    })
}

fn next_7_dates() -> Vec<String> {
    let base_date = laravel::now().in_tz("Asia/Jakarta").unwrap_or_else(|_| {
        laravel::now()
            .in_tz("UTC")
            .expect("UTC timezone is always valid")
    });

    (0..7)
        .map(|day| {
            base_date
                .date()
                .checked_add(day.days())
                .unwrap_or_else(|_| base_date.date())
                .to_string()
        })
        .collect()
}

fn round_5(value: f64) -> f64 {
    (value * 100_000.0).round() / 100_000.0
}
