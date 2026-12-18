import MinoCore
import Observation

enum CheckoutChoice: Hashable {
    case current
    case branch(String)
    case worktree

    var checkout: Checkout {
        switch self {
        case .current:
            .current
        case .branch(let name):
            .branch(name: name)
        case .worktree:
            .worktree
        }
    }
}

@Observable
final class NewSessionModel {
    let composer = ComposerModel()
    var computer: ComputerID?
    var project: String?
    var checkout = CheckoutChoice.current
    private(set) var branches: [String] = []
    private(set) var isStarting = false
    var failure: CoreError?

    var canStart: Bool {
        computer != nil && composer.canSend && !isStarting
    }

    func prepare(_ computers: [Computer]) {
        guard computer == nil else { return }
        let reachable = computers.first { $0.state == .connected } ?? computers.first
        computer = reachable?.computerID
        choose(reachable)
    }

    func choose(_ computer: Computer?) {
        project = nil
        checkout = .current
        branches = []
        composer.choice = ModelChoices.starting(in: computer?.agents ?? [], last: composer.choice)
    }

    func loadBranches(_ store: HomeStore?) async {
        checkout = .current
        branches = []
        guard let store, let computer, let project else { return }
        do throws(CoreError) {
            branches = try await store.branches(of: project, on: computer)
        } catch {
            failure = error
        }
    }

    func start(_ store: HomeStore?) async -> SessionRef? {
        guard let store, let computer, let choice = composer.choice else { return nil }
        isStarting = true
        defer { isStarting = false }
        let draft = composer.take()
        let request = StartRequest(
            project: project,
            checkout: checkout.checkout,
            choice: choice,
            draft: draft,
        )
        do throws(CoreError) {
            return try await store.startSession(request, on: computer)
        } catch {
            composer.restore(draft)
            failure = error
            return nil
        }
    }
}
