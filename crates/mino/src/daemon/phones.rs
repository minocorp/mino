use std::path::PathBuf;

use anyhow::{Result, ensure};
use tokio::sync::Mutex;

use mino_proto::{AlertKind, Phone};

use crate::daemon::{push, stored};

const DEVICE_MAX_CHARS: usize = 200;

#[derive(Debug)]
pub struct Phones {
    file: PathBuf,
    known: Mutex<Vec<Phone>>,
}

impl Phones {
    pub fn new(file: PathBuf, saved: Vec<Phone>) -> Self {
        Self {
            file,
            known: Mutex::new(saved),
        }
    }

    pub async fn wanting(&self, kind: AlertKind) -> Vec<Phone> {
        let known = self.known.lock().await;
        let wanting = known.iter().filter(|phone| phone.kinds.contains(&kind));
        wanting.cloned().collect()
    }

    pub async fn enable(&self, phone: Phone) -> Result<()> {
        push::check_key(&phone.key)?;
        ensure!(is_device(&phone.device), "invalid device token");
        let mut known = self.known.lock().await;
        if known.contains(&phone) {
            return Ok(());
        }
        let mut next = known.clone();
        next.retain(|other| other.key != phone.key && other.device != phone.device);
        next.push(phone);
        stored::save(&self.file, &next).await?;
        *known = next;
        Ok(())
    }

    pub async fn disable(&self, key: &str) -> Result<()> {
        self.keep(|phone| phone.key != key).await
    }

    pub async fn forget(&self, gone: &Phone) -> Result<()> {
        self.keep(|phone| phone.device != gone.device).await
    }

    async fn keep(&self, is_kept: impl Fn(&Phone) -> bool) -> Result<()> {
        let mut known = self.known.lock().await;
        if known.iter().all(&is_kept) {
            return Ok(());
        }
        let mut next = known.clone();
        next.retain(is_kept);
        stored::save(&self.file, &next).await?;
        *known = next;
        Ok(())
    }
}

fn is_device(text: &str) -> bool {
    !text.is_empty()
        && text.len() <= DEVICE_MAX_CHARS
        && text.bytes().all(|byte| byte.is_ascii_hexdigit())
}

#[cfg(test)]
mod tests {
    use mino_proto::PushEnvironment;

    use super::*;
    use crate::daemon::tests::scratch_dir;

    fn phone(key: u8, device: &str) -> Phone {
        Phone {
            key: push::tests::key(key),
            device: device.into(),
            environment: PushEnvironment::Production,
            kinds: vec![AlertKind::Finished],
        }
    }

    #[tokio::test]
    async fn a_phone_with_a_new_device_token_replaces_itself() {
        let file = scratch_dir().join("phones.json");
        let phones = Phones::new(file.clone(), Vec::new());
        phones.enable(phone(1, "aa")).await.unwrap();
        phones.enable(phone(2, "bb")).await.unwrap();
        phones.enable(phone(1, "cc")).await.unwrap();
        let expected = [phone(2, "bb"), phone(1, "cc")];
        assert_eq!(phones.wanting(AlertKind::Finished).await, expected);
        assert_eq!(phones.wanting(AlertKind::Needed).await, []);
        assert_eq!(stored::load::<Vec<Phone>>(&file).await.unwrap(), expected);
    }

    #[tokio::test]
    async fn phones_leave_when_they_ask_or_are_gone() {
        let file = scratch_dir().join("phones.json");
        let phones = Phones::new(file, Vec::new());
        phones.enable(phone(1, "aa")).await.unwrap();
        phones.enable(phone(2, "bb")).await.unwrap();
        phones.disable(&phone(1, "aa").key).await.unwrap();
        assert_eq!(phones.wanting(AlertKind::Finished).await, [phone(2, "bb")]);
        phones.forget(&phone(2, "bb")).await.unwrap();
        assert_eq!(phones.wanting(AlertKind::Finished).await, []);
    }

    #[tokio::test]
    async fn malformed_phones_are_refused() {
        let file = scratch_dir().join("phones.json");
        let phones = Phones::new(file, Vec::new());
        assert!(phones.enable(phone(1, "../aa")).await.is_err());
        let short = Phone {
            key: "c2hvcnQ=".into(),
            ..phone(1, "aa")
        };
        assert!(phones.enable(short).await.is_err());
    }
}
