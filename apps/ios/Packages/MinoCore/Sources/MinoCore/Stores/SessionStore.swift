import Foundation

public enum SessionFeed: Sendable {
    case update(TranscriptUpdate)
    case failure(CoreError)
}

public struct SessionStore: Sendable {
    public let feed: AsyncStream<SessionFeed>
    private let link: SessionLink

    init(core: Core, ref: SessionRef, subagent: SubagentID?) throws(CoreError) {
        let (feed, continuation) = AsyncStream.makeStream(of: SessionFeed.self)
        let listener = SessionFeedListener(continuation: continuation)
        link = try CoreCall.make {
            guard let subagent else {
                return try core.openSession(
                    host: ref.computer.rawValue,
                    session: ref.session.rawValue,
                    listener: listener,
                )
            }
            return try core.openSubagent(
                host: ref.computer.rawValue,
                session: ref.session.rawValue,
                subagent: subagent.rawValue,
                listener: listener,
            )
        }
        self.feed = feed
    }

    public func send(_ message: OutgoingMessage) async throws(CoreError) {
        try await CoreCall.run {
            try await link.send(
                key: message.key.rawValue,
                draft: message.draft,
                choice: message.choice,
                delivery: message.delivery,
            )
        }
    }

    public func cancelQueued(_ message: QueuedMessage) async throws(CoreError) {
        try await CoreCall.run { try await link.cancelQueued(queued: message.id) }
    }

    public func revert(_ paths: [String]) async throws(CoreError) {
        try await CoreCall.run { try await link.revert(paths: paths) }
    }

    public func answer(_ answers: [String], to entry: UInt64) async throws(CoreError) {
        try await CoreCall.run { try await link.answer(entry: entry, answers: answers) }
    }

    public func stop() async throws(CoreError) -> Draft {
        try await CoreCall.run { try await link.stop() }
    }

    public func stopBackground(_ task: BackgroundTask) async throws(CoreError) {
        try await CoreCall.run { try await link.stopBackground(task: task.id) }
    }

    public func previewUndo(_ turn: UInt64) async throws(CoreError) -> UndoPreview {
        try await CoreCall.run { try await link.previewUndo(turn: turn) }
    }

    public func undo(_ turn: UInt64, scope: UndoScope) async throws(CoreError) -> Draft {
        try await CoreCall.run { try await link.undo(turn: turn, scope: scope) }
    }

    public func markRead() async throws(CoreError) {
        try await CoreCall.run { try await link.markRead() }
    }

    public func loadEarlier() async throws(CoreError) {
        try await CoreCall.run { try await link.loadEarlier() }
    }

    public func changes(in turn: UInt64) async throws(CoreError) -> [DiffFile] {
        try await CoreCall.run { try await link.changes(turn: turn) }
    }

    public func uncommitted() async throws(CoreError) -> [DiffFile] {
        try await CoreCall.run { try await link.uncommitted() }
    }

    public func output(
        of entry: UInt64,
        in subagent: SubagentID? = nil,
    ) async throws(CoreError) -> String {
        try await CoreCall.run {
            try await link.stepOutput(subagent: subagent?.rawValue, entry: entry)
        }
    }

    public func image(_ image: ShownImage) async throws(CoreError) -> Data {
        try await CoreCall.run { try await link.image(id: image.id) }
    }

    public func close() {
        link.close()
    }
}

private final class SessionFeedListener: SessionListener {
    private let continuation: AsyncStream<SessionFeed>.Continuation

    init(continuation: AsyncStream<SessionFeed>.Continuation) {
        self.continuation = continuation
    }

    deinit {
        continuation.finish()
    }

    func onTranscript(update: TranscriptUpdate) {
        continuation.yield(.update(update))
    }

    func onFailure(failure: CoreError) {
        continuation.yield(.failure(failure))
    }
}
