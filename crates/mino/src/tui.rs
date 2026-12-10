use std::time::Duration;

use anyhow::Result;
use mino_proto::{Call, StatusResult};
use ratatui::crossterm::event::{Event, KeyCode, KeyEventKind};
use ratatui::style::Stylize;
use ratatui::text::Line;
use ratatui::text::Span;
use ratatui::widgets::Paragraph;
use ratatui::{DefaultTerminal, Frame};

use crate::client::Client;

const TICK: Duration = Duration::from_millis(500);

pub async fn run(client: &mut Client) -> Result<()> {
    let mut terminal = ratatui::init();
    let result = event_loop(&mut terminal, client).await;
    ratatui::restore();
    result
}

async fn event_loop(terminal: &mut DefaultTerminal, client: &mut Client) -> Result<()> {
    loop {
        let status = client.call(Call::Status).await.ok();
        terminal.draw(|frame| draw(frame, status.as_ref()))?;
        if quit_requested()? {
            return Ok(());
        }
    }
}

fn quit_requested() -> Result<bool> {
    if !ratatui::crossterm::event::poll(TICK)? {
        return Ok(false);
    }
    if let Event::Key(key) = ratatui::crossterm::event::read()?
        && key.kind == KeyEventKind::Press
    {
        return Ok(matches!(key.code, KeyCode::Char('q') | KeyCode::Esc));
    }
    Ok(false)
}

fn draw(frame: &mut Frame<'_>, status: Option<&StatusResult>) {
    let paragraph = Paragraph::new(render_lines(status)).centered();
    frame.render_widget(paragraph, frame.area());
}

fn render_lines(status: Option<&StatusResult>) -> Vec<Line<'static>> {
    let quit_hint = Line::from("q quit").dim();
    match status {
        Some(status) => vec![
            Line::from(vec![
                Span::raw("mino daemon "),
                Span::raw(status.version.clone()).bold(),
            ]),
            Line::from(format!("pid     {}", status.pid)),
            Line::from(format!("clients {}", status.clients)),
            Line::from(format!("uptime  {}s", status.uptime_secs)),
            Line::from(""),
            quit_hint,
        ],
        None => vec![
            Line::from("daemon is not responding").bold(),
            Line::from(""),
            quit_hint,
        ],
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_status() -> StatusResult {
        StatusResult {
            version: "9.9.9".into(),
            pid: 42,
            clients: 2,
            uptime_secs: 60,
        }
    }

    #[test]
    fn running_view_shows_daemon_details() {
        let status = sample_status();
        let rendered = render_lines(Some(&status))
            .iter()
            .map(Line::to_string)
            .collect::<Vec<_>>()
            .join("\n");
        assert!(rendered.contains("9.9.9"));
        assert!(rendered.contains("pid     42"));
        assert!(rendered.contains("clients 2"));
    }

    #[test]
    fn disconnected_view_names_the_problem() {
        let rendered = render_lines(None)
            .iter()
            .map(Line::to_string)
            .collect::<Vec<_>>()
            .join("\n");
        assert!(rendered.contains("daemon is not responding"));
    }
}
