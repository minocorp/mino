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
                agent: UserDefaults.standard.bool(forKey: codexKey) ? .codex : .claude,
                model: model,
                effort: UserDefaults.standard.string(forKey: effortKey),
            )
        }
        set {
            UserDefaults.standard.set(newValue?.model, forKey: modelKey)
            UserDefaults.standard.set(newValue?.effort, forKey: effortKey)
            UserDefaults.standard.set(newValue?.agent == .codex, forKey: codexKey)
        }
    }

    private static let computerKey = "start.computer"
    private static let projectKey = "start.project"
    private static let modelKey = "start.model"
    private static let effortKey = "start.effort"
    private static let codexKey = "start.isCodex"
}
