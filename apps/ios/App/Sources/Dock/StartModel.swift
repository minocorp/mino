import Foundation
import MinoCore

@Observable
final class StartModel {
    let composer = ComposerModel(draftKey: "draft.start")
    private(set) var computer: ComputerID?
    private(set) var project: String?
    var checkout = CheckoutChoice.current
    private(set) var branches: [String] = []
    private(set) var isStarting = false
    @ObservationIgnored private var failed: StartRequest?

    var target: ComposerTarget? {
        computer.map { computer in
            ComposerTarget(
                computer: computer,
                project: project,
                files: project.map { .project(id: $0) },
            )
        }
    }

    func prepare(_ computers: [Computer]) {
        let known = computers.first { $0.computerID == computer && !$0.isOffline }
        if let known {
            keepKnown(in: known)
            return
        }
        let reachable = computers.filter { !$0.isOffline }
        let last = reachable.first { $0.computerID == LastStart.computer }
        guard let next = last ?? reachable.first ?? computers.first else { return }
        computer = next.computerID
        project = next.projects.first { $0.id == LastStart.project }?.id ?? next.projects.first?.id
        checkout = .current
        keepKnown(in: next)
    }

    func choose(_ project: String?, on computer: Computer, store: HomeStore?) {
        let isMoving = self.computer != computer.computerID
        self.computer = computer.computerID
        self.project = project
        checkout = .current
        composer.choice = ModelChoices.starting(in: computer.agents, last: composer.choice)
        LastStart.computer = computer.computerID
        LastStart.project = project
        guard isMoving, let target else { return }
        Task {
            await composer.move(to: target, store: store)
        }
    }

    func loadBranches(_ store: HomeStore?) async {
        branches = []
        guard let store, let computer, let project else { return }
        do throws(CoreError) {
            branches = try await store.branches(of: project, on: computer)
        } catch {
            composer.failure = error
        }
    }

    func start(_ store: HomeStore?) async -> SessionRef? {
        guard let store, let computer, let choice = composer.choice, !isStarting else {
            return nil
        }
        isStarting = true
        defer { isStarting = false }
        LastStart.choice = choice
        let preserved = composer.attachments
        let request = request(composer.take(), choice: choice)
        do throws(CoreError) {
            let ref = try await store.startSession(request, on: computer)
            failed = nil
            checkout = .current
            return ref
        } catch {
            failed = request
            composer.restore(request.draft, attachments: preserved)
            composer.failure = error
            return nil
        }
    }

    private func keepKnown(in computer: Computer) {
        if !computer.projects.contains(where: { $0.id == project }), project != nil {
            project = nil
        }
        let last = composer.choice ?? LastStart.choice
        composer.choice = ModelChoices.starting(in: computer.agents, last: last)
    }

    private func request(_ draft: Draft, choice: ModelChoice) -> StartRequest {
        let request = StartRequest(
            key: failed?.key ?? UUID().uuidString,
            project: project,
            checkout: checkout.checkout,
            choice: choice,
            draft: draft,
        )
        guard let failed, failed != request else { return request }
        return StartRequest(
            key: UUID().uuidString,
            project: project,
            checkout: checkout.checkout,
            choice: choice,
            draft: draft,
        )
    }
}
