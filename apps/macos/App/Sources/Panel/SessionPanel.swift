import MinoCore

nonisolated enum PanelTab: Codable, Hashable, Sendable {
    case changes(turn: UInt64?, path: String?)
    case terminal(id: String, number: UInt32)

    static let allChanges = Self.changes(turn: nil, path: nil)

    var key: String {
        switch self {
        case .changes:
            Self.changesKey
        case .terminal(let id, _):
            id
        }
    }

    var isChanges: Bool {
        switch self {
        case .changes:
            true
        case .terminal:
            false
        }
    }

    func isTerminal(_ terminal: String) -> Bool {
        switch self {
        case .changes:
            false
        case .terminal(let id, _):
            id == terminal
        }
    }

    private static let changesKey = "changes"
}

nonisolated struct SessionPanel: Codable, Equatable, Sendable {
    static let closed = Self()

    var isOpen = false
    var tabs: [PanelTab] = []
    var active = 0

    var reviewedTurn: UInt64? {
        guard isOpen, tabs.indices.contains(active),
            case .changes(let turn, _) = tabs[active]
        else { return nil }
        return turn
    }

    var hasChanges: Bool {
        tabs.contains(where: \.isChanges)
    }

    mutating func toggle() {
        if isOpen {
            isOpen = false
        } else if tabs.isEmpty {
            self = Self(isOpen: true, tabs: [.allChanges], active: 0)
        } else {
            isOpen = true
        }
    }

    mutating func showChanges(turn: UInt64?, path: String?) {
        let tab = PanelTab.changes(turn: turn, path: path)
        isOpen = true
        if let index = tabs.firstIndex(where: \.isChanges) {
            tabs[index] = tab
            active = index
        } else {
            tabs.append(tab)
            active = tabs.count - 1
        }
    }

    mutating func stopReviewing() {
        let wasReviewing = reviewedTurn != nil
        tabs = tabs.map { $0.isChanges ? .allChanges : $0 }
        isOpen = isOpen && !wasReviewing
    }

    mutating func add(_ terminal: Terminal) {
        isOpen = true
        if let index = tabs.firstIndex(where: { $0.isTerminal(terminal.id) }) {
            active = index
        } else {
            tabs.append(.terminal(id: terminal.id, number: terminal.number))
            active = tabs.count - 1
        }
    }

    mutating func pick(_ index: Int) {
        guard tabs.indices.contains(index) else { return }
        active = index
    }

    mutating func close(_ index: Int) {
        guard tabs.indices.contains(index) else { return }
        tabs.remove(at: index)
        if tabs.isEmpty {
            self = .closed
        } else {
            active = index < active ? active - 1 : min(active, tabs.count - 1)
        }
    }

    mutating func drop(terminal: String) {
        guard let index = tabs.firstIndex(where: { $0.isTerminal(terminal) }) else { return }
        close(index)
    }

    mutating func keep(_ terminals: [Terminal]) {
        let alive = Set(terminals.map(\.id))
        for tab in tabs where !tab.isChanges && !alive.contains(tab.key) {
            drop(terminal: tab.key)
        }
        let shown = Set(tabs.map(\.key))
        tabs += terminals.filter { !shown.contains($0.id) }
            .map { .terminal(id: $0.id, number: $0.number) }
    }
}
