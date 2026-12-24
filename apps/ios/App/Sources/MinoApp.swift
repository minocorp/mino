import MinoCore
import SwiftUI

@main
struct MinoApp: App {
    @State private var home = HomeModel()
    @State private var navigation = NavigationModel()
    @State private var composers = ComposersModel()
    @UIApplicationDelegateAdaptor private var alerts: AlertsModel
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .modifier(AlertsFollower())
                .environment(home)
                .environment(navigation)
                .environment(composers)
                .environment(alerts)
                .font(.mino.body)
                .tint(.mino.foreground)
                .task {
                    await home.follow()
                }
        }
        .onChange(of: scenePhase) { _, phase in
            follow(phase)
        }
    }

    private func follow(_ phase: ScenePhase) {
        switch phase {
        case .active:
            home.resume()
        case .background:
            home.suspendLater()
        case .inactive:
            break
        @unknown default:
            break
        }
    }
}
