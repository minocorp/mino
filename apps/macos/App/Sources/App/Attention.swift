import MinoCore

nonisolated struct AttentionAlert: Sendable, Equatable {
    enum Reason: Sendable, Equatable {
        case question
        case failed
        case finished
    }

    let ref: SessionRef
    let hostName: String
    let title: String
    let reason: Reason
}

nonisolated struct AttentionTracker: Sendable {
    private struct Seen: Sendable {
        let status: SessionStatus
        let isUnread: Bool
    }

    private var seen: [String: [String: Seen]] = [:]

    var waiting: Int {
        seen.values.flatMap(\.values).count { $0.status == .question || $0.isUnread }
    }

    mutating func observe(_ items: [InboxItem]) -> [AttentionAlert] {
        let online = items.filter { !$0.isOffline }
        let hosts = Dictionary(grouping: online, by: \.host)
        var alerts: [AttentionAlert] = []
        for (host, sessions) in hosts {
            let before = seen[host]
            if let before {
                alerts += sessions.compactMap { item in
                    reason(before[item.session.id], item.session).map { alert(item, reason: $0) }
                }
            }
            seen[host] = Dictionary(
                uniqueKeysWithValues: sessions.map {
                    (
                        $0.session.id,
                        Seen(status: $0.session.status, isUnread: $0.session.isUnread),
                    )
                }
            )
        }
        return alerts
    }

    private func reason(_ before: Seen?, _ session: Session) -> AttentionAlert.Reason? {
        let was = before?.status
        switch session.status {
        case .question where was != .question:
            return .question
        case .failed where was != .failed:
            return .failed
        case .idle where was == .working && session.isUnread:
            return .finished
        case .idle, .working, .question, .failed:
            return nil
        }
    }

    private func alert(_ item: InboxItem, reason: AttentionAlert.Reason) -> AttentionAlert {
        AttentionAlert(
            ref: item.id,
            hostName: item.hostName,
            title: item.session.title,
            reason: reason,
        )
    }
}
