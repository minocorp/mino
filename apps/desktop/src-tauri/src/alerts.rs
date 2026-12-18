use std::mem;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager, Runtime};
use tauri_plugin_notification::NotificationExt;

use crate::MAIN_WINDOW;
use crate::attention::{Alert, Reason, SessionKey};

const GATHER_FOR: Duration = Duration::from_millis(1500);
const NAMED_TITLES: usize = 3;
const ALERT_EVENT: &str = "attention";

#[derive(Debug, Default)]
pub struct Alerts {
    view: Mutex<Option<SessionKey>>,
    gathered: Mutex<Vec<Alert>>,
}

#[derive(Debug, PartialEq, Eq)]
struct Notice {
    title: String,
    body: String,
}

impl Alerts {
    pub fn set_view(&self, view: Option<SessionKey>) {
        *lock(&self.view) = view;
    }

    pub fn deliver<R: Runtime>(&self, app: &AppHandle<R>, alerts: Vec<Alert>) {
        if is_in_front(app) {
            self.show_inside(app, alerts);
            return;
        }
        let mut gathered = lock(&self.gathered);
        let is_first = gathered.is_empty();
        gathered.extend(alerts);
        if is_first && !gathered.is_empty() {
            let app = app.clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(GATHER_FOR).await;
                let alerts = mem::take(&mut *lock(&app.state::<Alerts>().gathered));
                notify(&app, &alerts);
            });
        }
    }

    fn show_inside<R: Runtime>(&self, app: &AppHandle<R>, alerts: Vec<Alert>) {
        let view = lock(&self.view).clone();
        for alert in alerts {
            let is_viewed = view
                .as_ref()
                .is_some_and(|view| view.host == alert.host && view.id == alert.session);
            if alert.reason != Reason::Finished && !is_viewed {
                let _ = app.emit(ALERT_EVENT, alert);
            }
        }
    }
}

pub fn show_waiting<R: Runtime>(app: &AppHandle<R>, waiting: usize) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        let count = i64::try_from(waiting).ok().filter(|count| *count > 0);
        let _ = window.set_badge_count(count);
    }
}

fn is_in_front<R: Runtime>(app: &AppHandle<R>) -> bool {
    app.get_webview_window(MAIN_WINDOW).is_some_and(|window| {
        window.is_visible().unwrap_or(false) && window.is_focused().unwrap_or(false)
    })
}

fn notify<R: Runtime>(app: &AppHandle<R>, alerts: &[Alert]) {
    let Some(notice) = notice(alerts) else {
        return;
    };
    let _ = app
        .notification()
        .builder()
        .title(notice.title)
        .body(notice.body)
        .show();
}

fn notice(alerts: &[Alert]) -> Option<Notice> {
    match alerts {
        [] => None,
        [alert] => Some(Notice {
            title: alert.title.clone(),
            body: format!("{} · {}", said(alert.reason), alert.host_name),
        }),
        many => Some(Notice {
            title: if many.iter().all(|alert| alert.reason == Reason::Finished) {
                format!("{} sessions finished", many.len())
            } else {
                format!("{} sessions need you", many.len())
            },
            body: titles(many),
        }),
    }
}

fn said(reason: Reason) -> &'static str {
    match reason {
        Reason::Question => "Needs your answer",
        Reason::Failed => "Failed",
        Reason::Finished => "Finished",
    }
}

fn titles(alerts: &[Alert]) -> String {
    let named: Vec<&str> = alerts
        .iter()
        .take(NAMED_TITLES)
        .map(|alert| alert.title.as_str())
        .collect();
    let rest = alerts.len().saturating_sub(NAMED_TITLES);
    if rest == 0 {
        named.join(", ")
    } else {
        format!("{} and {rest} more", named.join(", "))
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn alert(title: &str, reason: Reason) -> Alert {
        Alert {
            host: "local".into(),
            host_name: "This computer".into(),
            session: title.into(),
            title: title.into(),
            reason,
        }
    }

    #[test]
    fn one_alert_names_its_session_and_reason() {
        let notice = notice(&[alert("Fix the cart", Reason::Question)]).unwrap();
        assert_eq!(notice.title, "Fix the cart");
        assert_eq!(notice.body, "Needs your answer · This computer");
    }

    #[test]
    fn alerts_close_together_become_one_notice() {
        let alerts = [
            alert("a", Reason::Finished),
            alert("b", Reason::Question),
            alert("c", Reason::Finished),
            alert("d", Reason::Finished),
            alert("e", Reason::Finished),
        ];
        let notice = notice(&alerts).unwrap();
        assert_eq!(notice.title, "5 sessions need you");
        assert_eq!(notice.body, "a, b, c and 2 more");
    }

    #[test]
    fn finished_work_alone_says_finished() {
        let alerts = [alert("a", Reason::Finished), alert("b", Reason::Finished)];
        assert_eq!(notice(&alerts).unwrap().title, "2 sessions finished");
    }
}
