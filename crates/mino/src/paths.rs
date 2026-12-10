use std::io;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use interprocess::local_socket::Name;

const HOME_OVERRIDE_VAR: &str = "MINO_HOME";
#[cfg(unix)]
const SOCKET_FILE: &str = "mino.sock";

#[derive(Debug)]
pub struct Paths {
    pub data: PathBuf,
    pub logs: PathBuf,
    pub runtime: PathBuf,
}

impl Paths {
    pub fn resolve() -> Result<Self> {
        match std::env::var_os(HOME_OVERRIDE_VAR) {
            Some(home) => Ok(Self::under(PathBuf::from(home))),
            None => Self::platform_default(),
        }
    }

    fn under(home: PathBuf) -> Self {
        Self {
            logs: home.join("logs"),
            runtime: home.clone(),
            data: home,
        }
    }

    #[cfg(target_os = "macos")]
    fn platform_default() -> Result<Self> {
        const SUN_PATH_MAX: usize = 104;

        let home = dirs::home_dir().context("failed to find home directory")?;
        let data = home.join("Library/Application Support/mino");
        let fits_sun_path = data.join(SOCKET_FILE).as_os_str().len() < SUN_PATH_MAX;
        let runtime = if fits_sun_path {
            data.clone()
        } else {
            std::env::temp_dir().join("mino")
        };
        Ok(Self {
            data,
            logs: home.join("Library/Logs/mino"),
            runtime,
        })
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    fn platform_default() -> Result<Self> {
        let data = dirs::data_dir()
            .context("failed to find XDG data directory")?
            .join("mino");
        let logs = dirs::state_dir().map_or_else(|| data.join("logs"), |state| state.join("mino"));
        let runtime = dirs::runtime_dir().map_or_else(|| data.clone(), |run| run.join("mino"));
        Ok(Self {
            data,
            logs,
            runtime,
        })
    }

    #[cfg(windows)]
    fn platform_default() -> Result<Self> {
        let data = dirs::data_local_dir()
            .context("failed to find LOCALAPPDATA")?
            .join("mino");
        Ok(Self {
            logs: data.join("logs"),
            runtime: data.clone(),
            data,
        })
    }

    pub fn lock_file(&self) -> PathBuf {
        self.data.join("daemon.lock")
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
