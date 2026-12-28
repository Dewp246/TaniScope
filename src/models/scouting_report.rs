use laravel::auth::policy;
use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::models::{Field, User};

#[model]
pub struct ScoutingReport {
    pub id: u64,
    pub field_id: u64,
    pub user_id: u64,
    pub lat: f64,
    pub lng: f64,
    pub issue_type: String,
    pub severity: String,
    #[default]
    pub notes: String,
    #[default]
    pub recommendation: String,
    #[default]
    pub status: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub field: BelongsTo<Field>,
    #[belongs_to]
    pub user: BelongsTo<User>,
}

pub struct ScoutingReportPolicy;

#[policy]
impl ScoutingReportPolicy {
    pub fn create(user: &User, field: &Field) -> bool {
        user.is_admin() || user.id == field.user_id
    }

    pub fn update_status(user: &User) -> bool {
        user.is_admin()
    }
}

#[factory(ScoutingReport)]
pub struct ScoutingReportFactory;

impl ScoutingReportFactory {
    fn definition(_fake: &mut Faker) -> impl IntoCreate<ScoutingReport> {
        create!(ScoutingReport {
            field: Field::factory(),
            user: User::factory().petani(),
            lat: -6.3271,
            lng: 108.3219,
            issue_type: "hama",
            severity: "sedang",
            notes: "Terlihat gejala wereng batang coklat di tepi selatan.",
            recommendation: "Lakukan pengendalian terpadu (PHT), sanitasi gulma sekitar pematang, dan koordinasikan pengamatan bersama Poktan.",
            status: "open",
        })
    }
}
