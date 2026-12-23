import MinoCore
import Observation

@Observable
final class ReviewModel {
    private(set) var files: [DiffFile] = []
    private(set) var comments: [LineAnchor: ReviewComment] = [:]
    private(set) var isLoaded = false
    private(set) var loadFailure: CoreError?
    var failure: CoreError?
    var target: LineAnchor?
    @ObservationIgnored private let session: SessionModel
    @ObservationIgnored let scope: ReviewScope

    init(session: SessionModel, scope: ReviewScope) {
        self.session = session
        self.scope = scope
    }

    var orderedComments: [ReviewComment] {
        files.flatMap { file in
            comments.values.filter { $0.anchor.file == file.path }
                .sorted { $0.anchor.number < $1.anchor.number }
        }
    }

    func load() async {
        guard let store = session.store else {
            loadFailure = .Offline
            return
        }
        do throws(CoreError) {
            files = try await changes(from: store)
            loadFailure = nil
        } catch {
            loadFailure = error
        }
        isLoaded = true
    }

    func comment(_ text: String, on anchor: LineAnchor) {
        comments[anchor] =
            text.trimmed.isEmpty ? nil : ReviewComment(anchor: anchor, text: text.trimmed)
        target = nil
    }

    func revert(_ file: DiffFile) async {
        guard let store = session.store else { return }
        do throws(CoreError) {
            try await store.revert([file.path])
            await load()
        } catch {
            failure = error
        }
    }

    private func changes(from store: SessionStore) async throws(CoreError) -> [DiffFile] {
        switch scope {
        case .turn(let turn):
            try await store.changes(in: turn)
        case .uncommitted:
            try await store.uncommitted()
        }
    }
}
