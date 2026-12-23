import Foundation
import MinoCore

extension HomeModel {
    func otherChoice(than item: InboxItem) -> ModelChoice? {
        let agents = computer(item.id.computer)?.agents ?? []
        let others = agents.filter { $0.agent != item.session.choice.agent }
        return ModelChoices.starting(in: others, last: nil)
    }

    func reviewWithOtherAgent(_ item: InboxItem) async -> SessionRef? {
        guard let choice = otherChoice(than: item) else { return nil }
        let request = StartRequest(
            key: UUID().uuidString,
            project: item.session.project,
            checkout: .current,
            choice: choice,
            draft: Draft(
                text: String(localized: .sessionReviewRequest(item.session.title)),
                attachments: [],
            ),
        )
        var started: SessionRef?
        await perform { store throws(CoreError) in
            started = try await store.startSession(request, on: item.id.computer)
        }
        return started
    }
}
