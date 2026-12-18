import SwiftUI

@main
struct MinoApp: App {
    @State private var home = HomeModel()
    @State private var navigation = NavigationModel()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(home)
                .environment(navigation)
                .tint(.mino.primary)
                .task {
                    await home.follow()
                }
        }
        .onChange(of: scenePhase) { _, phase in
            home.follow(phase)
        }
    }
}
