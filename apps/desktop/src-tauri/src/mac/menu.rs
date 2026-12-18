use tauri::menu::{Menu, MenuItem, MenuItemKind, PredefinedMenuItem};
use tauri::{App, AppHandle, Emitter, Runtime};

const SETTINGS_ITEM: &str = "settings";

pub fn install<R: Runtime>(app: &App<R>) -> tauri::Result<()> {
    let menu = Menu::default(app.handle())?;
    if let Some(MenuItemKind::Submenu(application)) = menu.items()?.into_iter().next() {
        let settings =
            MenuItem::with_id(app, SETTINGS_ITEM, "Settings…", true, Some("CmdOrCtrl+,"))?;
        let separator = PredefinedMenuItem::separator(app)?;
        application.insert_items(&[&settings, &separator], 2)?;
    }
    app.set_menu(menu)?;
    app.on_menu_event(|app, event| {
        if event.id() == SETTINGS_ITEM {
            open_settings(app);
        }
    });
    Ok(())
}

fn open_settings<R: Runtime>(app: &AppHandle<R>) {
    super::lifecycle::bring_back(app);
    let _ = app.emit("open-settings", ());
}
