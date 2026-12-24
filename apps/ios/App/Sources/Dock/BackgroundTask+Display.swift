import Foundation
import MinoCore

typealias BackgroundTask = MinoCore.BackgroundTask

extension BackgroundTask {
    var shownTitle: String {
        title.isEmpty ? String(localized: .backgroundTask) : title
    }

    var startedAt: Date {
        Date(milliseconds: startedAtMs)
    }
}
