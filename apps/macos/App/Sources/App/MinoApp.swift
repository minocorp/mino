import AppKit
import DesignSystem
import SwiftUI

@main
struct MinoApp: App {
    @NSApplicationDelegateAdaptor private var delegate: AppDelegate
    @State private var app = AppModel()
    @AppStorage(Theme.key) private var theme = Theme.system

    init() {
        UserDefaults.standard.register(defaults: [Self.smoothingKey: 0])
        Typeface.register()
    }

    var body: some Scene {
        Window(Text(.appName), id: Self.mainWindow) {
            MainWindow()
                .environment(app)
                .tint(.mino.primary)
                .task {
                    delegate.model = app
                    app.start()
                }
                .onChange(of: theme, initial: true) {
                    NSApp.appearance = theme.appearance
                }
        }
        .windowStyle(.hiddenTitleBar)
        .defaultSize(width: Layout.windowWidth, height: Layout.windowHeight)
        .windowResizability(.contentMinSize)
        .commands {
            AppCommands(app: app)
        }
    }

    private static let mainWindow = "main"
    private static let smoothingKey = "AppleFontSmoothing"
}

enum Theme: String, CaseIterable, Identifiable {
    case system
    case light
    case dark

    static let key = "mino-theme"

    var id: Self {
        self
    }

    var appearance: NSAppearance? {
        switch self {
        case .system:
            nil
        case .light:
            NSAppearance(named: .aqua)
        case .dark:
            NSAppearance(named: .darkAqua)
        }
    }

    var shortLabel: LocalizedStringResource {
        switch self {
        case .system:
            .themeSystemShort
        case .light:
            .themeLight
        case .dark:
            .themeDark
        }
    }
}
