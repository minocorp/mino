import Foundation
import MinoCore

extension Computer {
    var isOffline: Bool {
        switch state {
        case .connected, .connecting:
            false
        case .offline, .notOwner, .outdated:
            true
        }
    }

    var shownName: String {
        name.isEmpty ? String(localized: .computersThisComputer) : name
    }

    func limits(for agent: Agent?, now: Date) -> [UsageLimit] {
        let known = limits.first { $0.agent == agent }?.limits ?? []
        return known.filter { ($0.resetsAt ?? .distantFuture) > now }
            .sorted { $0.windowMins < $1.windowMins }
    }

    var seenAt: Date {
        Date(milliseconds: seenAtMs)
    }

    var symbol: String {
        Self.symbols[os?.lowercased() ?? ""] ?? "desktopcomputer"
    }

    private static let symbols = [
        "macos": "laptopcomputer",
        "windows": "pc",
        "linux": "server.rack",
    ]
}
