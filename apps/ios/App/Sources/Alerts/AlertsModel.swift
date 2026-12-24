import MinoCore
import OSLog
import SealedAlerts
import SwiftUI
import UserNotifications

@Observable
final class AlertsModel: NSObject {
    private(set) var isNeededOn = UserDefaults.standard.bool(forKey: neededKey)
    private(set) var isFinishedOn = UserDefaults.standard.bool(forKey: finishedKey)
    private(set) var isDenied = false
    var tapped: SessionRef?
    private var device: String?

    override init() {
        super.init()
        UNUserNotificationCenter.current().delegate = self
    }

    func register() {
        if kinds.isEmpty {
            UIApplication.shared.unregisterForRemoteNotifications()
            device = nil
        } else {
            UIApplication.shared.registerForRemoteNotifications()
        }
    }

    func setNeeded(_ isOn: Bool) async {
        isNeededOn = await allows(isOn)
        UserDefaults.standard.set(isNeededOn, forKey: Self.neededKey)
        register()
    }

    func setFinished(_ isOn: Bool) async {
        isFinishedOn = await allows(isOn)
        UserDefaults.standard.set(isFinishedOn, forKey: Self.finishedKey)
        register()
    }

    func plan(for computers: [Computer]) -> AlertsPlan {
        let connected = computers.filter { $0.state == .connected }.map(\.computerID)
        return AlertsPlan(computers: Set(connected), kinds: kinds, device: device)
    }

    func carryOut(_ plan: AlertsPlan, store: HomeStore?) async {
        guard let store else { return }
        for computer in plan.computers {
            do {
                if plan.kinds.isEmpty {
                    try await disable(on: computer, store: store)
                } else if let device = plan.device {
                    let phone = Phone(
                        key: try AlertKeys.make(for: computer.rawValue).text,
                        device: device,
                        environment: Self.environment,
                        kinds: plan.kinds,
                    )
                    try await store.enableAlerts(phone, on: computer)
                }
            } catch {
                log("alerts not set", error)
            }
        }
    }

    func leave(_ computer: ComputerID, store: HomeStore) async {
        do {
            try await disable(on: computer, store: store)
        } catch {
            log("alerts not turned off", error)
        }
        do {
            try AlertKeys.remove(for: computer.rawValue)
        } catch {
            log("alert key not removed", error)
        }
    }

    func clear(_ seen: Set<SessionRef>) async {
        let center = UNUserNotificationCenter.current()
        let stale = await center.deliveredNotifications().map(\.request)
            .filter { request in
                SessionRef(userInfo: request.content.userInfo).map(seen.contains) ?? false
            }
        center.removeDeliveredNotifications(withIdentifiers: stale.map(\.identifier))
    }

    private var kinds: [AlertKind] {
        (isNeededOn ? [.needed] : []) + (isFinishedOn ? [.finished] : [])
    }

    private func disable(on computer: ComputerID, store: HomeStore) async throws {
        guard let key = try AlertKeys.all()[computer.rawValue] else { return }
        try await store.disableAlerts(key: key.text, on: computer)
        try AlertKeys.remove(for: computer.rawValue)
    }

    private func allows(_ isOn: Bool) async -> Bool {
        guard isOn else { return false }
        do {
            let isAllowed = try await UNUserNotificationCenter.current()
                .requestAuthorization(options: [.alert, .sound])
            isDenied = !isAllowed
            return isAllowed
        } catch {
            log("alerts refused", error)
            return false
        }
    }

    private func log(_ failure: StaticString, _ error: any Error) {
        Logger.app.error("\(failure): \(String(describing: error), privacy: .private)")
    }

    private static let neededKey = "alerts.needed"
    private static let finishedKey = "alerts.finished"
    #if DEBUG
    private static let environment = PushEnvironment.development
    #else
    private static let environment = PushEnvironment.production
    #endif
}

extension AlertsModel: UIApplicationDelegate {
    func application(
        _ application: UIApplication,
        didRegisterForRemoteNotificationsWithDeviceToken token: Data,
    ) {
        device =
            token.map { byte in
                let digits = String(byte, radix: 16)
                return digits.count == 1 ? "0\(digits)" : digits
            }
            .joined()
    }

    func application(
        _ application: UIApplication,
        didFailToRegisterForRemoteNotificationsWithError error: any Error,
    ) {
        log("no device token", error)
    }
}

extension AlertsModel: UNUserNotificationCenterDelegate {
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
    ) async {
        tapped = SessionRef(userInfo: response.notification.request.content.userInfo)
    }
}
