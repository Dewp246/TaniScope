use laravel::inertia;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::time::civil::Date;
use laravel::validation::{Sometimes, invalid};

use crate::actions::fields::validate_and_round_geojson;
use crate::models::{Field, FieldPolicy, User, WeatherCache};

#[laravel::input]
#[validate(authenticated)]
pub struct StoreField {
    #[validate(required, max_length(150))]
    pub name: String,
    #[validate(required, max_length(150))]
    pub region: String,
    #[validate(required, one_of(["Padi", "Jagung", "Cabai", "Bawang Merah"]))]
    pub commodity: String,
    #[validate(required)]
    pub planting_date: Date,
    #[validate(required)]
    pub estimated_harvest_date: Date,
    #[validate(required)]
    pub area_ha: f64,
    #[validate(min_value(0))]
    pub estimated_yield_ton: Option<f64>,
    #[validate(min_value(0))]
    pub farmer_price_per_kg: Option<i32>,
    #[validate(required)]
    pub geojson: serde_json::Value,
    #[validate(required, min_value(-90), max_value(90))]
    pub centroid_lat: f64,
    #[validate(required, min_value(-180), max_value(180))]
    pub centroid_lng: f64,
}

#[laravel::input]
#[validate(authorize(FieldPolicy::update, route))]
pub struct UpdateField {
    #[validate(required, max_length(150))]
    pub name: Sometimes<String>,
    #[validate(required, max_length(150))]
    pub region: Sometimes<String>,
    #[validate(required, one_of(["Padi", "Jagung", "Cabai", "Bawang Merah"]))]
    pub commodity: Sometimes<String>,
    #[validate(required)]
    pub planting_date: Sometimes<Date>,
    #[validate(required)]
    pub estimated_harvest_date: Sometimes<Date>,
    #[validate(required)]
    pub area_ha: Sometimes<f64>,
    #[validate(min_value(0))]
    pub estimated_yield_ton: Sometimes<f64>,
    #[validate(min_value(0))]
    pub farmer_price_per_kg: Sometimes<i32>,
    #[validate(one_of(["sehat", "waspada", "kritis"]))]
    pub status: Sometimes<String>,
    pub geojson: Sometimes<serde_json::Value>,
    #[validate(min_value(-90), max_value(90))]
    pub centroid_lat: Sometimes<f64>,
    #[validate(min_value(-180), max_value(180))]
    pub centroid_lng: Sometimes<f64>,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<StoreField>,
) -> laravel::Result<Redirect> {
    if !form.area_ha.is_finite() || form.area_ha <= 0.0 {
        invalid!(area_ha => "Luas lahan harus lebih besar dari 0 hektar.");
    }

    if form.estimated_harvest_date < form.planting_date {
        invalid!(
            estimated_harvest_date => "Perkiraan tanggal panen tidak boleh lebih awal dari tanggal tanam."
        );
    }

    let geojson = match validate_and_round_geojson(&form.geojson) {
        Ok(normalized) => normalized,
        Err(message) => invalid!(geojson => message),
    };

    create!(Field {
        user_id: user.id,
        name: form.name,
        region: form.region,
        commodity: form.commodity,
        planting_date: form.planting_date,
        estimated_harvest_date: form.estimated_harvest_date,
        area_ha: form.area_ha,
        estimated_yield_ton: form.estimated_yield_ton.unwrap_or(0.0),
        farmer_price_per_kg: form.farmer_price_per_kg.unwrap_or(0),
        status: "sehat",
        geojson: geojson,
        centroid_lat: round_5(form.centroid_lat),
        centroid_lng: round_5(form.centroid_lng),
    })
    .await?;

    inertia::flash("success", "Lahan baru berhasil disimpan.")?;

    Ok(Redirect::to("/map"))
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    mut field: Field,
    Valid(form): Valid<UpdateField>,
) -> laravel::Result<Redirect> {
    if !form.status.is_missing() && !user.is_admin() {
        return Err(laravel::abort(403));
    }

    if let Some(&area) = form.area_ha.present()
        && (!area.is_finite() || area <= 0.0)
    {
        invalid!(area_ha => "Luas lahan harus lebih besar dari 0 hektar.");
    }

    let next_name = form
        .name
        .present()
        .cloned()
        .unwrap_or_else(|| field.name.clone());
    let next_region = form
        .region
        .present()
        .cloned()
        .unwrap_or_else(|| field.region.clone());
    let next_commodity = form
        .commodity
        .present()
        .cloned()
        .unwrap_or_else(|| field.commodity.clone());
    let next_planting_date = form
        .planting_date
        .present()
        .copied()
        .unwrap_or(field.planting_date);
    let next_harvest_date = form
        .estimated_harvest_date
        .present()
        .copied()
        .unwrap_or(field.estimated_harvest_date);

    if next_harvest_date < next_planting_date {
        invalid!(
            estimated_harvest_date => "Perkiraan tanggal panen tidak boleh lebih awal dari tanggal tanam."
        );
    }
    let next_area_ha = form.area_ha.present().copied().unwrap_or(field.area_ha);
    let next_yield = form
        .estimated_yield_ton
        .present()
        .copied()
        .unwrap_or(field.estimated_yield_ton);
    let next_price = form
        .farmer_price_per_kg
        .present()
        .copied()
        .unwrap_or(field.farmer_price_per_kg);
    let next_status = form
        .status
        .present()
        .cloned()
        .unwrap_or_else(|| field.status.clone());
    let next_geojson = match form.geojson.present() {
        Some(raw) => match validate_and_round_geojson(raw) {
            Ok(normalized) => normalized,
            Err(message) => invalid!(geojson => message),
        },
        None => field.geojson.clone(),
    };
    let next_lat = form
        .centroid_lat
        .present()
        .copied()
        .map(round_5)
        .unwrap_or(field.centroid_lat);
    let next_lng = form
        .centroid_lng
        .present()
        .copied()
        .map(round_5)
        .unwrap_or(field.centroid_lng);

    let field_id = field.id;
    let centroid_moved =
        (next_lat - field.centroid_lat).abs() > 1e-6 || (next_lng - field.centroid_lng).abs() > 1e-6;
    let should_recalculate = centroid_moved && form.status.is_missing();

    laravel::db::transaction(async |_| {
        update!(field {
            name: next_name,
            region: next_region,
            commodity: next_commodity,
            planting_date: next_planting_date,
            estimated_harvest_date: next_harvest_date,
            area_ha: next_area_ha,
            estimated_yield_ton: next_yield,
            farmer_price_per_kg: next_price,
            status: next_status,
            geojson: next_geojson,
            centroid_lat: next_lat,
            centroid_lng: next_lng,
        })
        .await?;

        if centroid_moved {
            WeatherCache::query()
                .filter(WeatherCache::field_id.eq(field_id))
                .delete()
                .await?;

            if should_recalculate {
                crate::actions::scouting::recalculate_field_status(field_id).await?;
            }
        }

        Ok(())
    })
    .await?;

    inertia::flash("success", "Data lahan berhasil diperbarui.")?;

    Ok(Redirect::to("/map"))
}

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    field: Field,
) -> laravel::Result<Redirect> {
    user.authorize(FieldPolicy::delete, &field).await?;
    field.delete().await?;

    inertia::flash("success", "Lahan berhasil dihapus.")?;

    Ok(Redirect::to("/map"))
}

fn round_5(value: f64) -> f64 {
    (value * 100_000.0).round() / 100_000.0
}
