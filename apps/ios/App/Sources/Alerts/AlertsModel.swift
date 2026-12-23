import Foundation
import MinoCore
import OSLog
import UserNotifications

@Observable
final class AlertsModel: NSObject {
    private(set) var isNeededOn = UserDefaults.standard.bool(forKey: neededKey)
    private(set) var isFinishedOn = UserDefaults.standard.bool(forKey: finishedKey)
    private(set) var isDenied = false
    @ObservationIgnored var opened: ((SessionRef) -> Void)?

    var isOn: Bool {
        isNeededOn || isFinishedOn
    }

    func start() {
        UNUserNotificationCenter.current().delegate = self
    }

    func setNeeded(_ isOn: Bool) async {
        isNeededOn = await allows(isOn)
        UserDefaults.standard.set(isNeededOn, forKey: Self.neededKey)
    }

    func setFinished(_ isOn: Bool) async {
        isFinishedOn = await allows(isOn)
        UserDefaults.standard.set(isFinishedOn, forKey: Self.finishedKey)
    }

    func remember(_ items: [InboxItem]) {
        UserDefaults.standard.set(stamps(of: items), forKey: Self.seenKey)
    }

    func announce(_ items: [InboxItem]) async {
        guard isOn else { return }
        let seen = UserDefaults.standard.dictionary(forKey: Self.seenKey) ?? [:]
        remember(items)
        for item in items where isWanted(item) && seen[stampKey(item)] as? String != stamp(item) {
            await post(item)
        }
    }

    private func allows(_ isOn: Bool) async -> Bool {
        guard isOn else { return false }
        do {
            let isAllowed = try await UNUserNotificationCenter.current()
                .requestAuthorization(options: [.alert, .sound])
            isDenied = !isAllowed
            return isAllowed
        } catch {
            Logger.app.error("alerts refused: \(String(describing: error), privacy: .private)")
            return false
        }
    }

    private func isWanted(_ item: InboxItem) -> Bool {
        switch item.tone {
        case .question:
            isNeededOn
        case .failed:
            isNeededOn && item.session.isUnread
        case .unread:
            isFinishedOn
        case .working, nil:
            false
        }
    }

    private func post(_ item: InboxItem) async {
        let content = UNMutableNotificationContent()
        content.title = item.session.title
        content.body = item.preview
        content.sound = .default
        content.threadIdentifier = stampKey(item)
        content.userInfo = [Self.computerInfo: item.host, Self.sessionInfo: item.session.id]
        let request = UNNotificationRequest(
            identifier: stampKey(item),
            content: content,
            trigger: nil,
        )
        do {
            try await UNUserNotificationCenter.current().add(request)
        } catch {
            Logger.app.error("alert failed: \(String(describing: error), privacy: .private)")
        }
    }

    private func stamps(of items: [InboxItem]) -> [String: String] {
        Dictionary(items.map { (stampKey($0), stamp($0)) }) { $1 }
    }

    private func stampKey(_ item: InboxItem) -> String {
        "\(item.host)/\(item.session.id)"
    }

    private func stamp(_ item: InboxItem) -> String {
        "\(item.session.status) \(item.session.isUnread) \(item.session.updatedAtMs)"
    }

    private static let neededKey = "alerts.needed"
    private static let finishedKey = "alerts.finished"
    private static let seenKey = "alerts.seen"
    nonisolated private static let computerInfo = "computer"
    nonisolated private static let sessionInfo = "session"
}

extension AlertsModel: UNUserNotificationCenterDelegate {
    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
    ) async {
        let info = response.notification.request.content.userInfo
        guard let computer = info[Self.computerInfo] as? String,
            let session = info[Self.sessionInfo] as? String
        else { return }
        let ref = SessionRef(
            computer: ComputerID(rawValue: computer),
            session: SessionID(rawValue: session),
        )
        await open(ref)
    }

    private func open(_ ref: SessionRef) {
        opened?(ref)
    }
}
