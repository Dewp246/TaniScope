use laravel::inertia;
use laravel::model::update;
use laravel::prelude::*;

use crate::actions::scouting::{lock_field_for_status_update, recalculate_field_status};
use crate::models::{ScoutingReport, ScoutingReportPolicy};

#[laravel::input]
#[validate(authorize(ScoutingReportPolicy::update_status))]
pub struct UpdateScoutingStatus {
    #[validate(required, one_of(["open", "ditindaklanjuti", "selesai"]))]
    pub status: String,
}

pub async fn update(
    mut report: ScoutingReport,
    Valid(form): Valid<UpdateScoutingStatus>,
) -> laravel::Result<Redirect> {
    let field_id = report.field_id;
    let next_status = form.status;

    laravel::db::transaction(async |_| {
        lock_field_for_status_update(field_id).await?;

        update!(report {
            status: next_status,
        })
        .await?;

        recalculate_field_status(field_id).await?;
        Ok(())
    })
    .await?;

    inertia::flash("success", "Status laporan scouting berhasil diperbarui.")?;

    Ok(Redirect::back())
}
