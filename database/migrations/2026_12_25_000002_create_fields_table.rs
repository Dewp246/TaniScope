use laravel::db::{Transaction, col};

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("fields", |table| {
            table.id();
            table.foreign_id("user_id").constrained().cascade_on_delete();
            table.string("name").length(150);
            table.string("region").length(150);
            table.enumeration("commodity", ["Padi", "Jagung", "Cabai", "Bawang Merah"]);
            table.date("planting_date");
            table.date("estimated_harvest_date");
            table.double("area_ha");
            table.double("estimated_yield_ton").default(0.0);
            table.integer("farmer_price_per_kg").default(0);
            table
                .enumeration("status", ["sehat", "waspada", "kritis"])
                .default("sehat");
            table.jsonb("geojson");
            table.double("centroid_lat");
            table.double("centroid_lng");
            table.timestamps_tz();

            table.check("fields_area_ha_check", col("area_ha").gt(0.0));
            table.check(
                "fields_estimated_yield_ton_check",
                col("estimated_yield_ton").ge(0.0),
            );
            table.check(
                "fields_farmer_price_per_kg_check",
                col("farmer_price_per_kg").ge(0),
            );

            table.index("user_id");
            table.index("status");
            table.index("commodity");
        })
        .await
}
