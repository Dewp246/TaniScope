mod db_ready;
mod demo_reset;
mod inspire;
mod weather_warm;

use laravel::schedule::{self, Schedule};

#[schedule::tasks]
fn schedule(schedule: &mut Schedule) {
    schedule.command("inspire").hourly();
    schedule.command("weather:warm").hourly();
}
