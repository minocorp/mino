import AppKit
import MinoCore
import OSLog
import UserNotifications

enum Notices {
    static func ask() async {
        do {
            _ = try await UNUserNotificationCenter.current()
                .requestAuthorization(options: [.alert, .sound, .badge])
        } catch {
            Logger.app.error(
                "notifications refused: \(String(describing: error), privacy: .private)"
            )
        }
    }

    static func post(_ alerts: [AttentionAlert]) async {
        guard let first = alerts.first else { return }
        let content = UNMutableNotificationContent()
        if alerts.count == 1 {
            content.title = first.title
            content.body = String(localized: .noticeSingle(said(first.reason), first.hostName))
            content.userInfo = [
                hostKey: first.ref.computer.rawValue, sessionKey: first.ref.session.rawValue,
            ]
        } else {
            let isFinished = alerts.allSatisfy { $0.reason == .finished }
            content.title = String(
                localized: isFinished ? .noticeFinished(alerts.count) : .noticeNeedYou(alerts.count)
            )
            content.body = titles(alerts)
        }
        content.sound = .default
        let request = UNNotificationRequest(
            identifier: UUID().uuidString,
            content: content,
            trigger: nil,
        )
        do {
            try await UNUserNotificationCenter.current().add(request)
        } catch {
            Logger.app.error("notice failed: \(String(describing: error), privacy: .private)")
        }
    }

    nonisolated static func ref(in info: [AnyHashable: Any]) -> SessionRef? {
        guard let host = info[hostKey] as? String, let session = info[sessionKey] as? String else {
            return nil
        }
        return SessionRef(
            computer: ComputerID(rawValue: host),
            session: SessionID(rawValue: session),
        )
    }

    static func said(_ reason: AttentionAlert.Reason) -> String {
        switch reason {
        case .question:
            String(localized: .alertQuestion)
        case .failed:
            String(localized: .alertFailed)
        case .finished:
            String(localized: .alertFinished)
        }
    }

    private static func titles(_ alerts: [AttentionAlert]) -> String {
        let named = alerts.prefix(namedTitles).map(\.title).joined(separator: ", ")
        let rest = alerts.count - min(alerts.count, namedTitles)
        return rest > 0 ? String(localized: .noticeAndMore(named, rest)) : named
    }

    private static let namedTitles = 3
    nonisolated private static let hostKey = "host"
    nonisolated private static let sessionKey = "session"
}
