import Foundation
import MinoCore

enum LastStart {
    static var computer: ComputerID? {
        get {
            UserDefaults.standard.string(forKey: computerKey).map(ComputerID.init(rawValue:))
        }
        set {
            UserDefaults.standard.set(newValue?.rawValue, forKey: computerKey)
        }
    }

    static var project: String? {
        get {
            UserDefaults.standard.string(forKey: projectKey)
        }
        set {
            UserDefaults.standard.set(newValue, forKey: projectKey)
        }
    }

    static var choice: ModelChoice? {
        get {
            guard let model = UserDefaults.standard.string(forKey: modelKey) else { return nil }
            return ModelChoice(
                agent: storedAgent(),
                model: model,
                effort: UserDefaults.standard.string(forKey: effortKey),
            )
        }
        set {
            UserDefaults.standard.set(newValue?.model, forKey: modelKey)
            UserDefaults.standard.set(newValue?.effort, forKey: effortKey)
            UserDefaults.standard.set(newValue.map { storedKey(for: $0.agent) }, forKey: agentKey)
            UserDefaults.standard.set(newValue?.agent == .codex, forKey: codexKey)
        }
    }

    private static func storedAgent() -> Agent {
        if let raw = UserDefaults.standard.string(forKey: agentKey) {
            if raw == "codex" {
                return .codex
            }
            if raw == "antigravity" {
                return .antigravity
            }
            return .claude
        }
        return UserDefaults.standard.bool(forKey: codexKey) ? .codex : .claude
    }

    private static func storedKey(for agent: Agent) -> String {
        switch agent {
        case .claude:
            "claude"
        case .codex:
            "codex"
        case .antigravity:
            "antigravity"
        }
    }

    private static let computerKey = "start.computer"
    private static let projectKey = "start.project"
    private static let modelKey = "start.model"
    private static let effortKey = "start.effort"
    private static let agentKey = "start.agent"
    private static let codexKey = "start.isCodex"
}
