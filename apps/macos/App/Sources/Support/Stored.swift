import MinoCore

nonisolated struct Place: Codable, Hashable, Sendable {
    static let local = Self(host: localHost, project: nil)
    static let localHost = "local"

    var host: String
    var project: String?
}

nonisolated struct StoredChoice: Codable, Hashable, Sendable {
    let agent: String
    let model: String
    let effort: String?
}

nonisolated struct StoredRoute: Codable, Sendable {
    enum Kind: String, Codable, Sendable {
        case newSession
        case session
        case settings
    }

    let kind: Kind
    let host: String?
    let session: String?
}

nonisolated struct StoredAttachment: Codable, Hashable, Sendable {
    let host: String
    let id: String
    let name: String
    let mediaType: String
}

extension ModelChoice {
    nonisolated init?(stored: StoredChoice) {
        guard let agent = Agent(name: stored.agent) else { return nil }
        self.init(agent: agent, model: stored.model, effort: stored.effort)
    }

    nonisolated var stored: StoredChoice {
        StoredChoice(agent: agent.name, model: model, effort: effort)
    }
}

extension Agent {
    nonisolated init?(name: String) {
        guard let agent = [Self.claude, .codex].first(where: { $0.name == name }) else {
            return nil
        }
        self = agent
    }

    nonisolated var name: String {
        switch self {
        case .claude:
            "claude"
        case .codex:
            "codex"
        }
    }
}
