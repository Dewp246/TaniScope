use laravel::inertia;
use laravel::model::update;
use laravel::prelude::*;

use crate::actions::scouting::recalculate_field_status;
use crate::models::{ScoutingReport, ScoutingReportPolicy, User};

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateScoutingStatus {
    #[validate(required, one_of(["open", "ditindaklanjuti", "selesai"]))]
    pub status: String,
}

pub async fn update(
    Authenticated(user): Authenticated<User>,
    mut report: ScoutingReport,
    Valid(form): Valid<UpdateScoutingStatus>,
) -> laravel::Result<Redirect> {
    user.authorize(ScoutingReportPolicy::update_status, ()).await?;

    let field_id = report.field_id;
    update!(report {
        status: form.status,
    })
    .await?;

    recalculate_field_status(field_id).await?;
    inertia::flash("success", "Status laporan scouting berhasil diperbarui.")?;

    Ok(Redirect::back())
}
