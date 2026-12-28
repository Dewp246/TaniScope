use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("scouting_reports", |table| {
            table.id();
            table.foreign_id("field_id").constrained().cascade_on_delete();
            table.foreign_id("user_id").constrained().restrict_on_delete();
            table.double("lat");
            table.double("lng");
            table.enumeration(
                "issue_type",
                ["hama", "genangan", "kekeringan", "penyakit"],
            );
            table.enumeration("severity", ["rendah", "sedang", "tinggi"]);
            table.text("notes").default("");
            table.text("recommendation").default("");
            table
                .enumeration("status", ["open", "ditindaklanjuti", "selesai"])
                .default("open");
            table.timestamps_tz();

            table.index(["field_id", "status"]);
        })
        .await
}
