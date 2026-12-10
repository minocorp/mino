use anyhow::Result;
use mino::client::Client;
use mino::paths::Paths;
use mino_proto::{Call, StatusResult};

#[tauri::command]
async fn daemon_status() -> Option<StatusResult> {
    let paths = Paths::resolve().ok()?;
    let mut client = Client::connect(&paths).await.ok()??;
    client.call(Call::Status).await.ok()
}

#[tauri::command]
async fn daemon_stop() -> Result<(), String> {
    let paths = Paths::resolve().map_err(|err| stringify(&err))?;
    let mut client = Client::connect(&paths)
        .await
        .map_err(|err| stringify(&err))?
        .ok_or("daemon is not running")?;
    let _: serde_json::Value = client
        .call(Call::Stop)
        .await
        .map_err(|err| stringify(&err))?;
    Ok(())
}

fn stringify(err: &anyhow::Error) -> String {
    err.to_string()
}

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![daemon_status, daemon_stop])
        .run(tauri::generate_context!())
        .expect("error while running the mino desktop app");
}
