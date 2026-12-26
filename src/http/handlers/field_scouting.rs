use laravel::inertia;
use laravel::model::create;
use laravel::prelude::*;

use crate::actions::scouting::{
    lock_field_for_status_update, recalculate_field_status, recommendation_for,
};
use crate::models::{Field, ScoutingReport, ScoutingReportPolicy, User};

#[laravel::input]
#[validate(authorize(ScoutingReportPolicy::create, route))]
pub struct StoreScoutingReport {
    #[validate(required, min_value(-90), max_value(90))]
    pub lat: f64,
    #[validate(required, min_value(-180), max_value(180))]
    pub lng: f64,
    #[validate(required, one_of(["hama", "genangan", "kekeringan", "penyakit"]))]
    pub issue_type: String,
    #[validate(required, one_of(["rendah", "sedang", "tinggi"]))]
    pub severity: String,
    #[validate(max_length(2000))]
    pub notes: Option<String>,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    field: Field,
    Valid(form): Valid<StoreScoutingReport>,
) -> laravel::Result<Redirect> {
    let field_id = field.id;
    let user_id = user.id;
    let lat = round_5(form.lat);
    let lng = round_5(form.lng);
    let issue_type = form.issue_type;
    let severity = form.severity;
    let notes = form.notes.unwrap_or_default();
    let recommendation = recommendation_for(&issue_type, &severity);

    laravel::db::transaction(async |_| {
        lock_field_for_status_update(field_id).await?;

        create!(ScoutingReport {
            field_id: field_id,
            user_id: user_id,
            lat: lat,
            lng: lng,
            issue_type: issue_type,
            severity: severity,
            notes: notes,
            recommendation: recommendation,
            status: "open",
        })
        .await?;

        recalculate_field_status(field_id).await?;
        Ok(())
    })
    .await?;

    inertia::flash("success", "Laporan Field Scouting berhasil disimpan.")?;

    Ok(Redirect::to("/map"))
}

fn round_5(value: f64) -> f64 {
    (value * 100_000.0).round() / 100_000.0
}
