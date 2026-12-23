import BackgroundTasks
import Foundation
import OSLog

enum BackgroundCheck {
    static let identifier = "ai.minocorp.mino.check"
    static let grace = Duration.seconds(20)

    static func schedule() {
        let request = BGAppRefreshTaskRequest(identifier: identifier)
        request.earliestBeginDate = Date(timeIntervalSinceNow: interval)
        do {
            try BGTaskScheduler.shared.submit(request)
        } catch {
            Logger.app.error("check not scheduled: \(String(describing: error), privacy: .private)")
        }
    }

    private static let interval: TimeInterval = 900
}
