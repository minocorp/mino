use std::io;
use std::path::{Path, PathBuf};

use interprocess::local_socket::Name;

pub const HOME_OVERRIDE_VAR: &str = "MINO_HOME";
#[cfg(unix)]
const SOCKET_FILE: &str = "mino.sock";

#[derive(Debug, Clone)]
pub struct Paths {
    pub data: PathBuf,
    pub logs: PathBuf,
    pub runtime: PathBuf,
    pub is_isolated: bool,
}

impl Paths {
    pub fn resolve() -> io::Result<Self> {
        match std::env::var_os(HOME_OVERRIDE_VAR) {
            Some(home) => Ok(Self {
                is_isolated: true,
                ..Self::at(PathBuf::from(home))
            }),
            None => Self::platform_default(),
        }
    }

    pub fn at(home: PathBuf) -> Self {
        Self {
            logs: home.join("logs"),
            runtime: home.clone(),
            data: home,
            is_isolated: false,
        }
    }

    #[cfg(target_os = "macos")]
    fn platform_default() -> io::Result<Self> {
        let home = dirs::home_dir().ok_or_else(|| missing("home directory"))?;
        let data = home.join("Library/Application Support/mino");
        Ok(Self {
            runtime: runtime_dir(&data),
            logs: home.join("Library/Logs/mino"),
            data,
            is_isolated: false,
        })
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    fn platform_default() -> io::Result<Self> {
        let data = dirs::data_dir()
            .ok_or_else(|| missing("XDG data directory"))?
            .join("mino");
        let logs = dirs::state_dir().map_or_else(|| data.join("logs"), |state| state.join("mino"));
        Ok(Self {
            runtime: runtime_dir(&data),
            logs,
            data,
            is_isolated: false,
        })
    }

    #[cfg(windows)]
    fn platform_default() -> io::Result<Self> {
        let data = dirs::data_local_dir()
            .ok_or_else(|| missing("LOCALAPPDATA"))?
            .join("mino");
        Ok(Self {
            logs: data.join("logs"),
            runtime: data.clone(),
            data,
            is_isolated: false,
        })
    }

    pub fn lock_file(&self) -> PathBuf {
        self.data.join("daemon.lock")
    }

    pub fn pid_file(&self) -> PathBuf {
        self.data.join("daemon.pid")
    }

    pub fn settings_file(&self) -> PathBuf {
        self.data.join("settings.json")
    }

    pub fn log_file(&self) -> PathBuf {
        self.logs.join("daemon.log")
    }

    pub fn ensure_dirs(&self) -> io::Result<()> {
        for dir in [&self.data, &self.logs, &self.runtime] {
            create_private_dir(dir)?;
        }
        Ok(())
    }

    #[cfg(unix)]
    pub fn socket(&self) -> PathBuf {
        self.runtime.join(SOCKET_FILE)
    }

    #[cfg(unix)]
    pub fn socket_name(&self) -> io::Result<Name<'static>> {
        use interprocess::local_socket::{GenericFilePath, ToFsName};
        self.socket().to_fs_name::<GenericFilePath>()
    }

    #[cfg(windows)]
    pub fn socket_name(&self) -> io::Result<Name<'static>> {
        use interprocess::local_socket::{GenericNamespaced, ToNsName};
        self.pipe().to_ns_name::<GenericNamespaced>()
    }

    #[cfg(unix)]
    pub fn socket_display(&self) -> String {
        self.socket().display().to_string()
    }

    #[cfg(windows)]
    pub fn socket_display(&self) -> String {
        format!(r"\\.\pipe\{}", self.pipe())
    }

    #[cfg(windows)]
    fn pipe(&self) -> String {
        format!(
            "mino-{:016x}",
            fnv1a(self.runtime.as_os_str().as_encoded_bytes())
        )
    }
}

fn missing(what: &str) -> io::Error {
    io::Error::new(io::ErrorKind::NotFound, format!("failed to find {what}"))
}

#[cfg(unix)]
fn runtime_dir(data: &Path) -> PathBuf {
    const SUN_PATH_MAX: usize = 104;
    if data.join(SOCKET_FILE).as_os_str().len() < SUN_PATH_MAX {
        return data.to_path_buf();
    }
    let uid = rustix::process::getuid().as_raw();
    std::env::temp_dir().join(format!("mino-{uid}"))
}

#[cfg(unix)]
fn create_private_dir(dir: &Path) -> io::Result<()> {
    use std::os::unix::fs::PermissionsExt;
    std::fs::create_dir_all(dir)?;
    std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700))
}

#[cfg(windows)]
fn create_private_dir(dir: &Path) -> io::Result<()> {
    std::fs::create_dir_all(dir)
}

#[cfg(windows)]
fn fnv1a(bytes: &[u8]) -> u64 {
    const OFFSET_BASIS: u64 = 0xcbf2_9ce4_8422_2325;
    const PRIME: u64 = 0x0100_0000_01b3;
    bytes.iter().fold(OFFSET_BASIS, |hash, &byte| {
        (hash ^ u64::from(byte)).wrapping_mul(PRIME)
    })
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn short_data_dir_holds_the_socket() {
        let data = Path::new("/home/me/.local/share/mino");
        assert_eq!(runtime_dir(data), data);
    }

    #[test]
    fn long_data_dir_moves_the_socket_to_a_per_user_temp_dir() {
        let data = PathBuf::from("/").join("x".repeat(120));
        let uid = rustix::process::getuid().as_raw();
        assert_eq!(
            runtime_dir(&data),
            std::env::temp_dir().join(format!("mino-{uid}"))
        );
    }
}
