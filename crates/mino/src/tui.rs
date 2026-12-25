use std::time::{Duration, SystemTime, UNIX_EPOCH};

use anyhow::Result;
use ratatui::crossterm::event::{
    Event as TerminalEvent, KeyCode, KeyEvent, KeyEventKind, KeyModifiers,
};
use ratatui::style::Stylize;
use ratatui::text::{Line, Span};
use ratatui::widgets::Paragraph;
use ratatui::{DefaultTerminal, Frame};
use tokio::sync::mpsc::error::TryRecvError;

use mino_client::{Connection, Notifications};
use mino_proto::{
    EVENT, Event, Notification, Status, Subscribe, SubscribeParams, TailscaleState, Topic,
};

const TICK: Duration = Duration::from_millis(200);

pub async fn run(connection: &Connection, notifications: &mut Notifications) -> Result<()> {
    let params = SubscribeParams {
        topic: Topic::Daemon,
    };
    let subscribed = connection.request::<Subscribe>(&params).await?;
    let mut view = View {
        subscription: subscribed.subscription,
        status: serde_json::from_value(subscribed.value).ok(),
    };
    let mut terminal = ratatui::init();
    let result =
        tokio::task::block_in_place(|| event_loop(&mut terminal, &mut view, notifications));
    ratatui::restore();
    result
}

#[derive(Debug)]
struct View {
    subscription: u64,
    status: Option<Status>,
}

impl View {
    fn apply(&mut self, notifications: &mut Notifications) {
        loop {
            match notifications.try_recv() {
                Ok(notification) => {
                    if let Some(status) = self.status_from(notification) {
                        self.status = Some(status);
                    }
                }
                Err(TryRecvError::Empty) => return,
                Err(TryRecvError::Disconnected) => {
                    self.status = None;
                    return;
                }
            }
        }
    }

    fn status_from(&self, notification: Notification) -> Option<Status> {
        if notification.method != EVENT {
            return None;
        }
        let event: Event = serde_json::from_value(notification.params).ok()?;
        if event.subscription != self.subscription {
            return None;
        }
        serde_json::from_value(event.value).ok()
    }
}

fn event_loop(
    terminal: &mut DefaultTerminal,
    view: &mut View,
    notifications: &mut Notifications,
) -> Result<()> {
    loop {
        view.apply(notifications);
        terminal.draw(|frame| draw(frame, view.status.as_ref()))?;
        if quit_requested()? {
            return Ok(());
        }
    }
}

fn quit_requested() -> Result<bool> {
    if !ratatui::crossterm::event::poll(TICK)? {
        return Ok(false);
    }
    if let TerminalEvent::Key(key) = ratatui::crossterm::event::read()? {
        return Ok(is_quit_key(key));
    }
    Ok(false)
}

fn is_quit_key(key: KeyEvent) -> bool {
    if key.kind != KeyEventKind::Press {
        return false;
    }
    match key.code {
        KeyCode::Char('q') | KeyCode::Esc => true,
        KeyCode::Char('c') => key.modifiers.contains(KeyModifiers::CONTROL),
        _ => false,
    }
}

fn draw(frame: &mut Frame<'_>, status: Option<&Status>) {
    let paragraph = Paragraph::new(render_lines(status, unix_now_secs())).centered();
    frame.render_widget(paragraph, frame.area());
}

fn render_lines(status: Option<&Status>, now_secs: u64) -> Vec<Line<'static>> {
    let quit_hint = Line::from("q quit").dim();
    let Some(status) = status else {
        return vec![
            Line::from("daemon is not responding").bold(),
            Line::from(""),
            quit_hint,
        ];
    };
    vec![
        Line::from(vec![
            Span::raw("mino daemon "),
            Span::raw(status.version.clone()).bold(),
        ]),
        Line::from(format!("pid       {}", status.pid)),
        Line::from(format!("clients   {}", status.clients)),
        Line::from(format!(
            "uptime    {}s",
            now_secs.saturating_sub(status.started_at_secs)
        )),
        Line::from(format!("tailscale {}", tailscale_label(status))),
        Line::from(""),
        quit_hint,
    ]
}

fn tailscale_label(status: &Status) -> &'static str {
    match status.tailscale.state {
        TailscaleState::Off => "off",
        TailscaleState::Serving => "serving",
        TailscaleState::Unavailable => "unavailable",
        TailscaleState::Unknown => "unknown",
    }
}

fn unix_now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs())
}

#[cfg(test)]
mod tests {
    use mino_proto::TailscaleStatus;

    use super::*;

    fn sample_status() -> Status {
        Status {
            version: "9.9.9".into(),
            pid: 42,
            started_at_secs: 1_000,
            clients: 2,
            tailscale: TailscaleStatus {
                state: TailscaleState::Serving,
                ..TailscaleStatus::default()
            },
            is_isolated: false,
            limits: Vec::new(),
        }
    }

    fn rendered(status: Option<&Status>) -> String {
        render_lines(status, 1_060)
            .iter()
            .map(Line::to_string)
            .collect::<Vec<_>>()
            .join("\n")
    }

    #[test]
    fn running_view_shows_daemon_details() {
        let rendered = rendered(Some(&sample_status()));
        assert!(rendered.contains("9.9.9"));
        assert!(rendered.contains("pid       42"));
        assert!(rendered.contains("clients   2"));
        assert!(rendered.contains("uptime    60s"));
        assert!(rendered.contains("tailscale serving"));
    }

    #[test]
    fn disconnected_view_names_the_problem() {
        assert!(rendered(None).contains("daemon is not responding"));
    }

    #[test]
    fn events_for_other_subscriptions_are_ignored() {
        let view = View {
            subscription: 1,
            status: None,
        };
        let event = |subscription: u64| Notification {
            jsonrpc: mino_proto::JsonRpc::V2,
            method: EVENT.into(),
            params: serde_json::json!({
                "subscription": subscription,
                "value": serde_json::to_value(sample_status()).unwrap(),
            }),
        };
        assert_eq!(view.status_from(event(2)), None);
        assert_eq!(view.status_from(event(1)), Some(sample_status()));
    }

    #[test]
    fn quit_keys_include_q_escape_and_ctrl_c() {
        let press = |code, modifiers| KeyEvent::new(code, modifiers);
        assert!(is_quit_key(press(KeyCode::Char('q'), KeyModifiers::NONE)));
        assert!(is_quit_key(press(KeyCode::Esc, KeyModifiers::NONE)));
        assert!(is_quit_key(press(
            KeyCode::Char('c'),
            KeyModifiers::CONTROL
        )));
        assert!(!is_quit_key(press(KeyCode::Char('c'), KeyModifiers::NONE)));
        let mut release = press(KeyCode::Char('c'), KeyModifiers::CONTROL);
        release.kind = KeyEventKind::Release;
        assert!(!is_quit_key(release));
    }
}
