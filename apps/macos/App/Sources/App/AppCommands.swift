import MinoCore
import SwiftUI

struct AppCommands: Commands {
    let app: AppModel

    var body: some Commands {
        CommandGroup(replacing: .appSettings) {
            Button(.menuSettings) {
                app.openSettings(.computer)
            }
            .keyboardShortcut(",")
        }
        CommandGroup(replacing: .newItem) {
            Button(.menuNewSession) {
                app.show(.newSession)
            }
            .keyboardShortcut("n")
            Button(.menuAddProject) {
                app.openAddProject()
            }
            .keyboardShortcut("o", modifiers: [.command, .shift])
        }
        CommandGroup(replacing: .sidebar) {
            Button(app.isSidebarShown ? .menuHideSidebar : .menuShowSidebar) {
                app.toggleSidebar()
            }
            .keyboardShortcut("b")
            PanelCommand(app: app)
            Button(.menuSearch) {
                app.requestSearch()
            }
            .keyboardShortcut("k")
            Divider()
            Button(.menuBack) {
                app.goBack()
            }
            .keyboardShortcut("[")
            .disabled(!app.canGoBack)
            Button(.menuForward) {
                app.goForward()
            }
            .keyboardShortcut("]")
            .disabled(!app.canGoForward)
        }
        CommandMenu(Text(.menuSession)) {
            SessionCommands(app: app)
        }
        CommandGroup(replacing: .help) {
            Button(.menuShortcuts) {
                app.openSettings(.shortcuts)
            }
            .keyboardShortcut("/")
            Button(.menuShowLogs) {
                app.showLogs()
            }
        }
    }
}

private struct SessionCommands: View {
    let app: AppModel

    var body: some View {
        let item = app.route.session.flatMap(app.item)
        let model = app.route.session.flatMap(app.session)
        Button(.menuStop) {
            model?.stop()
        }
        .keyboardShortcut(".")
        .disabled(model?.canStop != true)
        Button(.menuNewTerminal) {
            model?.openTerminal()
        }
        .keyboardShortcut("t")
        .disabled(model?.isOffline ?? true)
        Divider()
        Button(.menuMarkRead) {
            if let item {
                app.markRead(item.id)
            }
        }
        .disabled(item?.session.isUnread != true)
        Button(.menuRename) {
            app.renaming = item?.id
            app.isSidebarShown = true
        }
        .disabled(item == nil || item?.isOffline == true)
        Button(.menuDelete) {
            app.deleting = item
        }
        .disabled(item == nil || item?.isOffline == true)
    }
}

private struct PanelCommand: View {
    let app: AppModel

    var body: some View {
        let item = app.route.session.flatMap(app.item)
        let model = item.flatMap { app.session($0.id) }
        Button(model?.panel.isOpen == true ? .menuHidePanel : .menuShowPanel) {
            model?.togglePanel()
        }
        .keyboardShortcut("j")
        .disabled(model == nil)
    }
}
