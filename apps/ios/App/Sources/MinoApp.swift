import MinoMobile
import OSLog
import SwiftUI

@main
struct MinoApp: App {
    init() {
        Logger.app.info("core protocol revision \(protocolRevision())")
    }

    var body: some Scene {
        WindowGroup {
            RootView()
        }
    }
}
