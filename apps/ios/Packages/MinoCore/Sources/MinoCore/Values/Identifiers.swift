public struct ComputerID: Hashable, Sendable {
    public let rawValue: String

    public init(rawValue: String) {
        self.rawValue = rawValue
    }
}

public struct SessionID: Hashable, Sendable {
    public let rawValue: String

    public init(rawValue: String) {
        self.rawValue = rawValue
    }
}

public struct SubagentID: Hashable, Sendable {
    public let rawValue: String

    public init(rawValue: String) {
        self.rawValue = rawValue
    }
}

public struct TerminalID: Hashable, Sendable {
    public let rawValue: String

    public init(rawValue: String) {
        self.rawValue = rawValue
    }
}

public struct SessionRef: Hashable, Sendable {
    public let computer: ComputerID
    public let session: SessionID

    public init(computer: ComputerID, session: SessionID) {
        self.computer = computer
        self.session = session
    }
}

extension Computer: Identifiable {
    public var computerID: ComputerID {
        ComputerID(rawValue: id)
    }
}

extension InboxItem: Identifiable {
    public var id: SessionRef {
        SessionRef(computer: ComputerID(rawValue: host), session: SessionID(rawValue: session.id))
    }
}

extension InboxSection: Identifiable {
    public var id: Attention {
        attention
    }
}

extension Project: Identifiable {}

extension Model: Identifiable {}

extension AgentCatalog: Identifiable {
    public var id: Agent {
        agent
    }
}

extension TurnOutline: Identifiable {}

extension StepRow: Identifiable {}

extension BackgroundTask: Identifiable {}

extension UsageLimit: Identifiable {
    public var id: UInt32 {
        windowMins
    }
}

extension Message: Identifiable {}

extension DiffFile: Identifiable {
    public var id: String {
        path
    }
}

extension Row: Identifiable {
    public var id: UInt64 {
        switch self {
        case .message(let message, _):
            message.id
        case .text(let id, _), .steps(let id, _), .agents(let id, _), .images(let id, _),
            .asked(let id, _), .work(let id, _, _):
            id
        }
    }
}

extension WorkBlock: Identifiable {
    public var id: UInt64 {
        switch self {
        case .text(let id, _), .steps(let id, _), .agents(let id, _):
            id
        }
    }
}

extension StepGroup: Identifiable {
    public var id: UInt64 {
        switch self {
        case .single(let step):
            step.id
        case .looked(let id, _):
            id
        }
    }
}

extension DiffLine: Identifiable {
    public var id: String {
        "\(oldNumber ?? 0):\(newNumber ?? 0)"
    }
}

extension DiffHunk: Identifiable {
    public var id: String {
        lines.first?.id ?? context
    }
}
