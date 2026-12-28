use laravel::config::Section;

#[derive(Debug, Clone, Section)]
pub struct TaniscopeConfig {
    #[env("OPEN_METEO_BASE_URL", default = "https://api.open-meteo.com/v1/forecast")]
    pub open_meteo_base_url: String,

    #[env("WEATHER_CACHE_TTL_MINUTES", default = 360)]
    pub weather_cache_ttl_minutes: i64,

    #[env("DEMO_ENABLED", default = true)]
    pub demo_enabled: bool,

    #[env("DEMO_PETANI_EMAIL", default = "petani@taniscope.id")]
    pub demo_petani_email: String,

    #[env("DEMO_PETANI_PASSWORD", default = "password123")]
    pub demo_petani_password: String,

    #[env("DEMO_ADMIN_EMAIL", default = "admin@taniscope.id")]
    pub demo_admin_email: String,

    #[env("DEMO_ADMIN_PASSWORD", default = "password123")]
    pub demo_admin_password: String,

    #[env("VAPID_PUBLIC_KEY", default = "")]
    pub vapid_public_key: String,

    #[env("VAPID_PRIVATE_KEY", default = "")]
    pub vapid_private_key: String,

    #[env("VAPID_SUBJECT", default = "mailto:admin@taniscope.me")]
    pub vapid_subject: String,
}

impl TaniscopeConfig {
    pub fn push_public_key(&self) -> Option<String> {
        let trimmed = self.vapid_public_key.trim();
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed.to_string())
        }
    }

    pub fn is_web_push_configured(&self) -> bool {
        !self.vapid_public_key.trim().is_empty() && !self.vapid_private_key.trim().is_empty()
    }
}
