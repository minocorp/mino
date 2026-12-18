use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use tauri::{AppHandle, CloseRequestApi, Manager, Runtime, Url, WebviewWindow, Window};
use tauri_plugin_window_state::AppHandleExt;

use crate::{MAIN_WINDOW, saved_state};

const RELEASE_AFTER: Duration = Duration::from_mins(5);
const BLANK: &str = "about:blank";

#[derive(Debug, Default)]
pub struct Lifecycle {
    hidden: AtomicU64,
    is_released: AtomicBool,
    page: Mutex<Option<Url>>,
}

pub fn hide_instead_of_closing<R: Runtime>(window: &Window<R>, api: &CloseRequestApi) {
    api.prevent_close();
    let app = window.app_handle();
    let _ = app.save_window_state(saved_state());
    let _ = window.hide();
    let lifecycle = app.state::<Lifecycle>();
    let hidden = lifecycle.hidden.fetch_add(1, Ordering::SeqCst) + 1;
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(RELEASE_AFTER).await;
        release_page(&app, hidden);
    });
}

pub fn bring_back<R: Runtime>(app: &AppHandle<R>) {
    let Some(window) = app.get_webview_window(MAIN_WINDOW) else {
        return;
    };
    let lifecycle = app.state::<Lifecycle>();
    lifecycle.hidden.fetch_add(1, Ordering::SeqCst);
    if lifecycle.is_released.swap(false, Ordering::SeqCst) {
        let page = lifecycle
            .page
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .take();
        if let Some(page) = page {
            let _ = window.navigate(page);
        }
    }
    let _ = window.show();
    let _ = window.set_focus();
}

fn release_page<R: Runtime>(app: &AppHandle<R>, hidden: u64) {
    let lifecycle = app.state::<Lifecycle>();
    let Some(window) = app.get_webview_window(MAIN_WINDOW) else {
        return;
    };
    let is_still_hidden =
        lifecycle.hidden.load(Ordering::SeqCst) == hidden && !window.is_visible().unwrap_or(true);
    if !is_still_hidden || lifecycle.is_released.load(Ordering::SeqCst) {
        return;
    }
    if let Some(page) = blank_in(&window) {
        *lifecycle
            .page
            .lock()
            .unwrap_or_else(PoisonError::into_inner) = Some(page);
        lifecycle.is_released.store(true, Ordering::SeqCst);
    }
}

fn blank_in<R: Runtime>(window: &WebviewWindow<R>) -> Option<Url> {
    let page = window.url().ok()?;
    let blank = Url::parse(BLANK).ok()?;
    window.navigate(blank).ok()?;
    Some(page)
}
