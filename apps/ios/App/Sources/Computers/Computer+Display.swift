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
