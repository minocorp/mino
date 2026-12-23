import MinoCore
import SwiftUI

@main
struct MinoApp: App {
    @State private var home = HomeModel()
    @State private var navigation = NavigationModel()
    @State private var composers = ComposersModel()
    @State private var alerts = AlertsModel()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(home)
                .environment(navigation)
                .environment(composers)
                .environment(alerts)
                .font(.mino.body)
                .tint(.mino.foreground)
                .task {
                    alerts.opened = navigation.open
                    alerts.start()
                    await home.follow()
                }
                .onChange(of: home.items) { _, items in
                    guard scenePhase == .background else { return }
                    Task {
                        await alerts.announce(items)
                    }
                }
        }
        .onChange(of: scenePhase) { _, phase in
            follow(phase)
        }
        .backgroundTask(.appRefresh(BackgroundCheck.identifier)) {
            await check()
        }
    }

    private func follow(_ phase: ScenePhase) {
        switch phase {
        case .active:
            home.resume()
        case .background:
            alerts.remember(home.items)
            if alerts.isOn {
                BackgroundCheck.schedule()
            }
            home.suspendLater()
        case .inactive:
            break
        @unknown default:
            break
        }
    }

    private func check() async {
        BackgroundCheck.schedule()
        await home.check(for: BackgroundCheck.grace)
        await alerts.announce(home.items)
    }
}
