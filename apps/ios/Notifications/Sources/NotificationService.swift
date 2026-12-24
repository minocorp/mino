import CryptoKit
import OSLog
import SealedAlerts
import UserNotifications

nonisolated final class NotificationService: UNNotificationServiceExtension {
    override func didReceive(
        _ request: UNNotificationRequest,
        withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void,
    ) {
        contentHandler(opened(request.content) ?? request.content)
    }

    private func opened(_ sealed: UNNotificationContent) -> UNNotificationContent? {
        guard let message = sealed.userInfo[Self.messageKey] as? String,
            let alert = OpenedAlert(message: message, keys: keys()),
            let content = sealed.mutableCopy() as? UNMutableNotificationContent
        else { return nil }
        content.title = alert.title
        content.body = alert.body
        content.userInfo = alert.address.userInfo
        return content
    }

    private func keys() -> [String: SymmetricKey] {
        do {
            return try AlertKeys.all()
        } catch {
            Self.log.error("no alert keys: \(String(describing: error), privacy: .private)")
            return [:]
        }
    }

    private static let messageKey = "message"
    private static let log = Logger(
        subsystem: "ai.minocorp.mino.notifications",
        category: "alerts",
    )
}
