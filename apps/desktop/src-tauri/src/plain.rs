use tauri::{App, AppHandle, CloseRequestApi, RunEvent, Runtime, Window};

pub fn set_up<R: Runtime>(_app: &App<R>) {}

pub fn close_requested<R: Runtime>(_window: &Window<R>, _api: &CloseRequestApi) {}

pub fn follow<R: Runtime>(_app: &AppHandle<R>, _event: &RunEvent) {}
