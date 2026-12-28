use laravel::model::update;

use crate::models::{Field, ScoutingReport, WeatherCache};

pub fn recommendation_for(issue_type: &str, severity: &str) -> &'static str {
    match (issue_type, severity) {
        ("hama", "rendah") => {
            "Pantau populasi hama secara berkala pagi/sore dan pasang perangkap fisik atau agen hayati."
        }
        ("hama", "sedang") => {
            "Lakukan pengendalian terpadu (PHT), sanitasi gulma sekitar pematang, dan koordinasikan pengamatan bersama Poktan."
        }
        ("hama", "tinggi") => {
            "Isolasi area terdampak, segera laporkan ke Penyuluh Pertanian untuk tindakan pengendalian massal dan rekomendasi pestisida sesuai dosis."
        }
        ("genangan", "rendah") => {
            "Bersihkan saluran drainase tepi agar aliran air permukaan tetap lancar."
        }
        ("genangan", "sedang") => {
            "Buat parit pembuangan sementara, turunkan tinggi muka air, dan tunda pemupukan susulan hingga surut."
        }
        ("genangan", "tinggi") => {
            "Segera pompa/alirkan air dari petak utama, amankan tanaman muda, dan ajukan verifikasi risiko gagal panen ke Penyuluh."
        }
        ("kekeringan", "rendah") => {
            "Optimalkan mulsa organik untuk menjaga kelembapan tanah dan jadwalkan penyiraman pagi/sore."
        }
        ("kekeringan", "sedang") => {
            "Lakukan irigasi bergilir pada fase kritis tanaman dan kurangi dosis pupuk nitrogen berlebih."
        }
        ("kekeringan", "tinggi") => {
            "Prioritaskan pasokan air darurat/pompanisasi bersama Poktan dan evaluasi percepatan panen jika tanaman mendekati masak."
        }
        ("penyakit", "rendah") => {
            "Buang bagian daun/batang bergejala ringan dan perbaiki jarak tanam atau sirkulasi udara."
        }
        ("penyakit", "sedang") => {
            "Terapkan fungisida/bakterisida anjuran secara selektif pada blok terdampak serta hentikan pengairan berlebih."
        }
        ("penyakit", "tinggi") => {
            "Karantina petak sakit, musnahkan tanaman terinfeksi berat agar tidak menular, dan minta pendampingan langsung Penyuluh Dinas."
        }
        _ => "Lakukan pemantauan rutin dan koordinasikan dengan Penyuluh Pertanian setempat.",
    }
}

pub async fn lock_field_for_status_update(field_id: u64) -> laravel::Result<()> {
    let field_id_i64 = i64::try_from(field_id).map_err(|_| laravel::abort(404))?;
    let conn = laravel::db::default_connection()?;
    conn.query("SELECT 1 FROM fields WHERE id = $1 FOR UPDATE")
        .bind(field_id_i64)
        .use_write_connection()
        .scalar::<i32>()
        .await?;
    Ok(())
}

pub async fn recalculate_field_status(field_id: u64) -> laravel::Result<String> {
    lock_field_for_status_update(field_id).await?;

    let active_reports = ScoutingReport::query()
        .filter(ScoutingReport::field_id.eq(field_id) & ScoutingReport::status.ne("selesai"))
        .get()
        .await?;

    let has_warning = WeatherCache::query()
        .filter(WeatherCache::field_id.eq(field_id))
        .first()
        .await?
        .map(|cache| cache.has_warning)
        .unwrap_or(false);

    let has_high = active_reports
        .iter()
        .any(|report| report.severity == "tinggi");
    let has_medium = active_reports
        .iter()
        .any(|report| report.severity == "sedang");

    let status = if has_high || (has_medium && has_warning) {
        "kritis"
    } else if !active_reports.is_empty() || has_warning {
        "waspada"
    } else {
        "sehat"
    };

    let mut field = Field::find_or_fail(field_id).await?;
    if field.status != status {
        update!(field { status: status }).await?;
    }

    Ok(status.to_string())
}
