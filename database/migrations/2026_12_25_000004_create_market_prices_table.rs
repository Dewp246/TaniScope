use laravel::db::{Transaction, col};

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("market_prices", |table| {
            table.id();
            table.enumeration("commodity", ["Padi", "Jagung", "Cabai", "Bawang Merah"]);
            table.string("region").length(150);
            table.integer("avg_farmer_price");
            table.integer("market_price");
            table.integer("het_price");
            table
                .enumeration("stock_status", ["surplus", "aman", "defisit"])
                .default("aman");
            table
                .foreign_id("updated_by")
                .nullable()
                .references("users")
                .null_on_delete();
            table.timestamp_tz("recorded_at").use_current();
            table.timestamps_tz();

            table.check(
                "market_prices_avg_farmer_price_check",
                col("avg_farmer_price").ge(0),
            );
            table.check("market_prices_market_price_check", col("market_price").ge(0));
            table.check("market_prices_het_price_check", col("het_price").ge(0));

            table.index(["commodity", "region"]);
        })
        .await
}
