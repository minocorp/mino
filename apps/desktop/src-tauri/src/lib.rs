mod alerts;
mod attention;
mod links;
mod log;
#[cfg(target_os = "macos")]
mod mac;
#[cfg(not(target_os = "macos"))]
mod plain;
mod watch;

use std::sync::Mutex;

use tauri::{AppHandle, Manager, State, WindowEvent};
use tauri_plugin_window_state::StateFlags;

use mino_client::Paths;

use crate::alerts::Alerts;
use crate::attention::{Attention, SessionKey, WatchedHost};
use crate::links::{Links, link_close, link_open, link_send};
#[cfg(target_os = "macos")]
use crate::mac as platform;
#[cfg(not(target_os = "macos"))]
use crate::plain as platform;
use crate::watch::Watch;

pub const MAIN_WINDOW: &str = "main";

pub fn run() {
    let paths = Paths::resolve().expect("failed to find where mino keeps its files");
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(saved_state())
                .build(),
        )
        .manage(paths)
        .manage(Links::default())
        .manage(Watch::default())
        .manage(Alerts::default())
        .manage(Mutex::new(Attention::default()))
        .invoke_handler(tauri::generate_handler![
            link_open,
            link_send,
            link_close,
            watch_hosts,
            set_view,
            start_daemon,
            restart_daemon,
            show_logs,
            log_error
        ])
        .setup(|app| {
            platform::set_up(app);
            app.state::<Watch>().start_local(app.handle());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                platform::close_requested(window, api);
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building the mino desktop app")
        .run(|app, event| platform::follow(app, &event));
}

fn saved_state() -> StateFlags {
    StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED | StateFlags::FULLSCREEN
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "tauri hands managed state to commands by value"
)]
fn watch_hosts(app: AppHandle, watch: State<'_, Watch>, hosts: Vec<WatchedHost>) {
    watch.set(&app, hosts);
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "tauri hands managed state to commands by value"
)]
fn set_view(alerts: State<'_, Alerts>, view: Option<SessionKey>) {
    alerts.set_view(view);
}

#[tauri::command]
async fn start_daemon(paths: State<'_, Paths>) -> Result<(), String> {
    mino_client::open_or_spawn(&paths, &watch::peer())
        .await
        .map(drop)
        .map_err(|err| err.to_string())
}

#[tauri::command]
async fn restart_daemon(paths: State<'_, Paths>) -> Result<(), String> {
    watch::restart_local(&paths)
        .await
        .map_err(|err| err.to_string())
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "tauri hands managed state to commands by value"
)]
fn show_logs(paths: State<'_, Paths>) -> Result<(), String> {
    tauri_plugin_opener::reveal_item_in_dir(paths.log_file()).map_err(|err| err.to_string())
}

#[tauri::command]
async fn log_error(paths: State<'_, Paths>, message: String) -> Result<(), String> {
    log::append(&paths, &message)
        .await
        .map_err(|err| err.to_string())
}
