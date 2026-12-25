use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("users", |table| {
            table.enumeration("role", ["petani", "admin"]).default("petani");
            table.string("region").length(150).default("Indonesia");
        })
        .await
}
