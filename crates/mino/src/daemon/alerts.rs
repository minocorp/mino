use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use pulldown_cmark::{Event, Parser, TagEnd};
use tokio::task::JoinSet;
use tokio::time::Instant;

use mino_proto::{AlertKind, Latest, Phone, Session, SessionStatus};

use crate::daemon::push::{Delivery, Message, Push};
use crate::daemon::{Daemon, shortened};

const TIME_TO_SEE_IT: Duration = Duration::from_secs(10);
const RETRY_MIN: Duration = Duration::from_mins(1);
const RETRY_MAX: Duration = Duration::from_mins(15);
const GIVE_UP_AFTER: Duration = Duration::from_hours(24);
const BODY_MAX_CHARS: usize = 300;

pub async fn follow(daemon: Arc<Daemon>) {
    let mut sessions = daemon.sessions.subscribe();
    let mut outbox = Outbox::default();
    outbox.remember(&sessions.borrow_and_update());
    let mut sending = JoinSet::new();
    loop {
        tokio::select! {
            changed = sessions.changed() => {
                if changed.is_err() {
                    return;
                }
                outbox.update(&sessions.borrow_and_update(), Instant::now());
            }
            () = until(outbox.next_due()) => {
                for alert in outbox.take_due(&sessions.borrow(), Instant::now()) {
                    sending.spawn(send(Arc::clone(&daemon), alert));
                }
            }
            Some(sent) = sending.join_next() => {
                if let Ok(sent) = sent {
                    outbox.settle(sent, Instant::now());
                }
            }
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Moment {
    status: SessionStatus,
    at_ms: u64,
}

#[derive(Debug, Default)]
struct Outbox {
    seen: HashMap<String, Moment>,
    waiting: HashMap<String, Waiting>,
}

#[derive(Debug)]
struct Waiting {
    moment: Moment,
    since: Instant,
    due: Option<Instant>,
    tries: u32,
    reached: Vec<Phone>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct Alert {
    kind: AlertKind,
    moment: Moment,
    message: Message,
    reached: Vec<Phone>,
}

#[derive(Debug)]
struct Sent {
    session: String,
    moment: Moment,
    reached: Vec<Phone>,
    is_complete: bool,
}

impl Outbox {
    fn remember(&mut self, sessions: &[Session]) {
        self.seen = sessions
            .iter()
            .map(|session| (session.id.clone(), moment_of(session)))
            .collect();
    }

    fn update(&mut self, sessions: &[Session], now: Instant) {
        for session in sessions {
            let moment = moment_of(session);
            if kind_of(session).is_none() {
                self.waiting.remove(&session.id);
            } else if self.seen.get(&session.id) != Some(&moment) {
                let waiting = Waiting {
                    moment,
                    since: now,
                    due: Some(now + TIME_TO_SEE_IT),
                    tries: 0,
                    reached: Vec::new(),
                };
                self.waiting.insert(session.id.clone(), waiting);
            }
        }
        self.remember(sessions);
        self.waiting.retain(|id, _| self.seen.contains_key(id));
    }

    fn next_due(&self) -> Option<Instant> {
        self.waiting
            .values()
            .filter_map(|waiting| waiting.due)
            .min()
    }

    fn take_due(&mut self, sessions: &[Session], now: Instant) -> Vec<Alert> {
        let mut alerts = Vec::new();
        for session in sessions {
            let Some(waiting) = self.waiting.get_mut(&session.id) else {
                continue;
            };
            if let Some(kind) = kind_of(session)
                && waiting.due.take_if(|due| *due <= now).is_some()
            {
                alerts.push(Alert {
                    kind,
                    moment: waiting.moment,
                    message: message_of(session),
                    reached: waiting.reached.clone(),
                });
            }
        }
        alerts
    }

    fn settle(&mut self, sent: Sent, now: Instant) {
        let Some(waiting) = self.waiting.get_mut(&sent.session) else {
            return;
        };
        if waiting.moment != sent.moment {
            return;
        }
        if sent.is_complete || now - waiting.since > GIVE_UP_AFTER {
            self.waiting.remove(&sent.session);
            return;
        }
        waiting.due = Some(now + retry_delay(waiting.tries));
        waiting.tries += 1;
        waiting.reached = sent.reached;
    }
}

async fn until(due: Option<Instant>) {
    match due {
        Some(due) => tokio::time::sleep_until(due).await,
        None => std::future::pending().await,
    }
}

async fn send(daemon: Arc<Daemon>, alert: Alert) -> Sent {
    let Alert {
        kind,
        moment,
        message,
        mut reached,
    } = alert;
    let mut is_complete = true;
    for phone in daemon.phones.wanting(kind).await {
        if reached.contains(&phone) {
            continue;
        }
        match send_to(&daemon, &phone, &message).await {
            Ok(Delivery::Accepted | Delivery::PhoneGone) => reached.push(phone),
            Ok(Delivery::TryLater) => is_complete = false,
            Err(err) => {
                daemon.log.line(format_args!("alert not sent: {err:#}"));
                reached.push(phone);
            }
        }
    }
    Sent {
        session: message.session,
        moment,
        reached,
        is_complete,
    }
}

async fn send_to(daemon: &Daemon, phone: &Phone, message: &Message) -> anyhow::Result<Delivery> {
    let delivery = daemon.courier.deliver(Push::seal(message, phone)?).await?;
    if delivery == Delivery::PhoneGone {
        daemon.phones.forget(phone).await?;
    }
    Ok(delivery)
}

fn moment_of(session: &Session) -> Moment {
    Moment {
        status: session.status,
        at_ms: session.updated_at_ms,
    }
}

fn kind_of(session: &Session) -> Option<AlertKind> {
    if !session.is_unread || session.is_archived {
        return None;
    }
    match session.status {
        SessionStatus::Question | SessionStatus::Failed => Some(AlertKind::Needed),
        SessionStatus::Idle => Some(AlertKind::Finished),
        SessionStatus::Working => None,
    }
}

fn message_of(session: &Session) -> Message {
    let text = match &session.latest {
        Some(Latest::Question { questions, .. }) => {
            questions.first().map_or("", |question| &question.text)
        }
        Some(Latest::Reply { text, .. }) => text,
        Some(Latest::Failure { message }) => message,
        Some(Latest::Step { .. }) | None => "",
    };
    Message {
        session: session.id.clone(),
        title: session.title.clone(),
        body: shortened(&plain(text), BODY_MAX_CHARS),
    }
}

fn plain(markdown: &str) -> String {
    let mut text = String::new();
    for event in Parser::new(markdown) {
        match event {
            Event::Text(part) | Event::Code(part) => text.push_str(&part),
            Event::SoftBreak
            | Event::HardBreak
            | Event::End(
                TagEnd::Paragraph | TagEnd::Heading(_) | TagEnd::Item | TagEnd::CodeBlock,
            ) => {
                text.push(' ');
            }
            _ => {}
        }
    }
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn retry_delay(tries: u32) -> Duration {
    RETRY_MIN.saturating_mul(1 << tries.min(4)).min(RETRY_MAX)
}

#[cfg(test)]
mod tests {
    use mino_proto::{Agent, ChangeTotals, ModelChoice, PushEnvironment, Question};
    use tokio::sync::mpsc;

    use super::*;
    use crate::daemon::push;
    use crate::daemon::tests::{FakeCourier, FakeTailscale, test_daemon_with, test_options};

    fn session(status: SessionStatus, at_ms: u64) -> Session {
        Session {
            id: "s1".into(),
            title: "Fix the total".into(),
            choice: ModelChoice {
                agent: Agent::Claude,
                model: "default".into(),
                effort: None,
            },
            project: None,
            worktree_branch: None,
            pull_request: None,
            status,
            is_unread: status != SessionStatus::Working,
            is_archived: false,
            is_archive_suggested: false,
            is_pinned: false,
            queued: Vec::new(),
            updated_at_ms: at_ms,
            working_since_ms: None,
            latest: None,
            background: Vec::new(),
            delay: None,
            context: None,
        }
    }

    fn replied(text: &str) -> Session {
        Session {
            latest: Some(Latest::Reply {
                text: text.into(),
                changes: ChangeTotals::default(),
            }),
            ..session(SessionStatus::Idle, 2)
        }
    }

    fn read(session: Session) -> Session {
        Session {
            is_unread: false,
            ..session
        }
    }

    fn working() -> Outbox {
        let mut outbox = Outbox::default();
        outbox.remember(&[session(SessionStatus::Working, 1)]);
        outbox
    }

    fn sent(alert: &Alert, is_complete: bool) -> Sent {
        Sent {
            session: "s1".into(),
            moment: alert.moment,
            reached: Vec::new(),
            is_complete,
        }
    }

    #[test]
    fn news_nobody_saw_is_sent_after_a_moment() {
        let start = Instant::now();
        let mut outbox = working();
        let sessions = [replied("**Fixed** the `total`.\n\n- one\n- two")];
        outbox.update(&sessions, start);
        assert_eq!(outbox.take_due(&sessions, start), []);
        assert_eq!(outbox.next_due(), Some(start + TIME_TO_SEE_IT));
        let alerts = outbox.take_due(&sessions, start + TIME_TO_SEE_IT);
        assert_eq!(alerts[0].kind, AlertKind::Finished);
        assert_eq!(alerts[0].message.body, "Fixed the total. one two");
        assert_eq!(outbox.next_due(), None);
    }

    #[test]
    fn news_somebody_saw_or_answered_is_dropped() {
        for next in [
            read(session(SessionStatus::Question, 2)),
            session(SessionStatus::Working, 3),
            Session {
                is_archived: true,
                ..session(SessionStatus::Question, 2)
            },
        ] {
            let mut outbox = working();
            outbox.update(&[session(SessionStatus::Question, 2)], Instant::now());
            outbox.update(&[next], Instant::now());
            assert_eq!(outbox.next_due(), None);
        }
        let mut outbox = working();
        outbox.update(&[session(SessionStatus::Question, 2)], Instant::now());
        outbox.update(&[], Instant::now());
        assert_eq!(outbox.next_due(), None);
    }

    #[test]
    fn sessions_marked_unread_by_hand_are_not_news() {
        let mut outbox = Outbox::default();
        outbox.remember(&[read(replied("Fixed"))]);
        outbox.update(&[replied("Fixed")], Instant::now());
        assert_eq!(outbox.next_due(), None);
    }

    #[test]
    fn a_second_question_is_news_even_when_the_answer_went_unnoticed() {
        let start = Instant::now();
        let mut outbox = working();
        outbox.update(&[session(SessionStatus::Question, 2)], start);
        let later = start + Duration::from_secs(5);
        outbox.update(&[session(SessionStatus::Question, 3)], later);
        assert_eq!(outbox.next_due(), Some(later + TIME_TO_SEE_IT));
    }

    #[test]
    fn unsent_news_is_tried_again_for_a_day() {
        let start = Instant::now();
        let sessions = [session(SessionStatus::Failed, 2)];
        let mut outbox = working();
        outbox.update(&sessions, start);
        let mut now = start + TIME_TO_SEE_IT;
        let mut delays = Vec::new();
        while let Some(alert) = outbox.take_due(&sessions, now).first() {
            outbox.settle(sent(alert, false), now);
            let Some(due) = outbox.next_due() else {
                break;
            };
            delays.push((due - now).as_secs() / 60);
            now = due;
        }
        assert_eq!(delays[..6], [1, 2, 4, 8, 15, 15]);
        assert!(now - start > GIVE_UP_AFTER);
    }

    #[test]
    fn an_old_result_leaves_newer_news_alone() {
        let start = Instant::now();
        let first = [session(SessionStatus::Question, 2)];
        let mut outbox = working();
        outbox.update(&first, start);
        let now = start + TIME_TO_SEE_IT;
        let alerts = outbox.take_due(&first, now);
        outbox.update(&[session(SessionStatus::Question, 3)], now);
        outbox.settle(sent(&alerts[0], true), now);
        assert_eq!(outbox.next_due(), Some(now + TIME_TO_SEE_IT));
    }

    #[test]
    fn a_question_tells_what_it_asks() {
        let question = Question {
            text: "Which size?".into(),
            options: Vec::new(),
            is_multiple: false,
        };
        let asked = Session {
            latest: Some(Latest::Question {
                entry: 1,
                questions: vec![question],
            }),
            ..session(SessionStatus::Question, 2)
        };
        assert_eq!(message_of(&asked).body, "Which size?");
        assert_eq!(message_of(&asked).title, "Fix the total");
    }

    #[test]
    fn long_replies_fit_in_one_push() {
        let message = message_of(&replied(&"가나다 ".repeat(1000)));
        let phone = phone(1, AlertKind::Finished);
        let push = Push::seal(&message, &phone).unwrap();
        assert!(push.message.len() < 2048);
    }

    fn phone(key: u8, kind: AlertKind) -> Phone {
        Phone {
            key: push::tests::key(key),
            device: format!("{key:02x}"),
            environment: PushEnvironment::Production,
            kinds: vec![kind],
        }
    }

    #[tokio::test]
    async fn each_phone_gets_the_kinds_it_wants_until_all_are_reached() {
        let (pushes, mut received) = mpsc::unbounded_channel();
        let courier = FakeCourier {
            pushes,
            ..FakeCourier::default()
        };
        courier
            .answers
            .lock()
            .unwrap()
            .extend([Delivery::PhoneGone, Delivery::TryLater]);
        let daemon = test_daemon_with(FakeTailscale::default(), courier, test_options());
        let gone = phone(1, AlertKind::Finished);
        let busy = phone(2, AlertKind::Finished);
        for phone in [&gone, &busy, &phone(3, AlertKind::Needed)] {
            daemon.phones.enable(phone.clone()).await.unwrap();
        }
        let alert = Alert {
            kind: AlertKind::Finished,
            moment: moment_of(&replied("Fixed")),
            message: message_of(&replied("Fixed")),
            reached: Vec::new(),
        };
        let first = send(Arc::clone(&daemon), alert.clone()).await;
        assert!(!first.is_complete);
        assert_eq!(first.reached, std::slice::from_ref(&gone));
        assert_eq!(received.recv().await.unwrap().device, gone.device);
        let push = received.recv().await.unwrap();
        assert_eq!(push.device, busy.device);
        assert_eq!(push::tests::open(&push.message, &busy.key)["body"], "Fixed");

        let reached = first.reached;
        let again = send(Arc::clone(&daemon), Alert { reached, ..alert }).await;
        assert!(again.is_complete);
        assert_eq!(received.recv().await.unwrap().device, busy.device);
        assert!(received.try_recv().is_err());
        assert_eq!(daemon.phones.wanting(AlertKind::Finished).await, [busy]);
    }
}
