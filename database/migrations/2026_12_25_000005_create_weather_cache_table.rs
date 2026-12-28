use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("weather_cache", |table| {
            table.id();
            table
                .foreign_id("field_id")
                .unique()
                .constrained()
                .cascade_on_delete();
            table.jsonb("payload_json");
            table.boolean("has_warning").default(false);
            table.text("warning_message").nullable();
            table.timestamp_tz("fetched_at").use_current();
            table.timestamps_tz();
        })
        .await
}
