import MinoCore
import SealedAlerts

extension SessionRef {
    nonisolated init?(userInfo: [AnyHashable: Any]) {
        guard let address = AlertAddress(userInfo: userInfo) else { return nil }
        self.init(
            computer: ComputerID(rawValue: address.computer),
            session: SessionID(rawValue: address.session),
        )
    }
}
