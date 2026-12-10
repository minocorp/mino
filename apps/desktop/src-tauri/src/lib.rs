use mino::client::Client;
use mino::paths::Paths;
use serde_json::Value;

#[tauri::command]
async fn rpc(request: Value) -> Result<Value, String> {
    let paths = Paths::resolve().map_err(|err| err.to_string())?;
    let mut client = Client::connect(&paths)
        .await
        .map_err(|err| err.to_string())?
        .ok_or("daemon is not running")?;
    client
        .call_raw(request)
        .await
        .map_err(|err| err.to_string())
}

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![rpc])
        .run(tauri::generate_context!())
        .expect("error while running the mino desktop app");
}
