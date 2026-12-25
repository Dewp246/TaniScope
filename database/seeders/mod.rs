use laravel::db::seeder;

use crate::actions::demo_seed::{seed_demo_users, seed_sample_dataset};

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    let users = seed_demo_users().await?;
    seed_sample_dataset(&users.admin).await?;

    Ok(())
}
