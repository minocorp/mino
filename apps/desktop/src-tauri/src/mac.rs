mod lifecycle;
mod menu;

use tauri::{App, AppHandle, CloseRequestApi, Manager, RunEvent, Runtime, Window};

use crate::mac::lifecycle::Lifecycle;

pub fn set_up<R: Runtime>(app: &App<R>) {
    app.manage(Lifecycle::default());
    let _ = menu::install(app);
}

pub fn close_requested<R: Runtime>(window: &Window<R>, api: &CloseRequestApi) {
    lifecycle::hide_instead_of_closing(window, api);
}

pub fn follow<R: Runtime>(app: &AppHandle<R>, event: &RunEvent) {
    if let RunEvent::Reopen { .. } = event {
        lifecycle::bring_back(app);
    }
}
