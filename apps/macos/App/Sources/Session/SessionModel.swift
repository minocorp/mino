import Foundation
import MinoCore
import OSLog

struct ReviewTarget: Equatable {
    let turn: UInt64
    let path: String?
}

@Observable
final class SessionModel {
    let ref: SessionRef
    private(set) var turns: [TurnContent] = []
    private(set) var hasEarlier = false
    private(set) var isLoaded = false
    private(set) var isLoadingEarlier = false
    private(set) var outputs: [UInt64: String] = [:]
    private(set) var earlierAnchor: UInt64?
    private(set) var endRequest = 0
    private(set) var revision = 0
    var expanded: Set<String> = []
    @ObservationIgnored let store: HomeStore
    @ObservationIgnored let app: AppModel
    @ObservationIgnored private var link: SessionStore?
    @ObservationIgnored private var task: Task<Void, Never>?
    @ObservationIgnored private var parsed: [UInt64: ParsedText] = [:]
    @ObservationIgnored private var isFresh = true

    init(ref: SessionRef, store: HomeStore, app: AppModel) {
        self.ref = ref
        self.store = store
        self.app = app
    }

    var item: InboxItem? {
        app.item(ref)
    }

    var isOffline: Bool {
        item?.isOffline ?? true
    }

    var isWorking: Bool {
        item?.session.status == .working && !isOffline
    }

    var canStop: Bool {
        isWorking
    }

    var canUndo: Bool {
        guard let item, !item.isOffline else { return false }
        return item.session.status != .working && item.session.status != .question
    }

    var question: OpenQuestion? {
        turns.last?.outline.question
    }

    func start() {
        guard task == nil else { return }
        task = Task { await follow() }
    }

    func close() {
        task?.cancel()
        link?.close()
    }

    func isExpanded(_ key: String) -> Bool {
        expanded.contains(key)
    }

    func toggle(_ key: String) {
        expanded.formSymmetricDifference([key])
    }

    func send(_ draft: Draft, choice: ModelChoice) async -> Bool {
        await perform { link throws(CoreError) in
            try await link.send(draft, choice: choice)
        } != nil
    }

    func stop() {
        Task {
            guard let unread = await stopped() else { return }
            app.drafts.giveBack(ref.draftKey, draft: unread, host: ref.computer.rawValue)
        }
    }

    func answer(_ answers: [String], to entry: UInt64) async {
        _ = await perform { link throws(CoreError) in
            try await link.answer(answers, to: entry)
        }
    }

    func undo(_ turn: UInt64, scope: UndoScope) {
        Task {
            guard let draft = await undone(turn, scope: scope) else { return }
            app.drafts.giveBack(ref.draftKey, draft: draft, host: ref.computer.rawValue)
            review(nil)
        }
    }

    func loadOutput(of step: UInt64) async {
        guard outputs[step] == nil else { return }
        let text = await perform { link throws(CoreError) in
            try await link.output(of: step)
        }
        outputs[step] = text ?? ""
    }

    func changes(in turn: UInt64) async throws(CoreError) -> [DiffFile] {
        guard let link else { throw .Offline }
        return try await link.changes(in: turn)
    }

    func uncommitted() async throws(CoreError) -> [DiffFile] {
        guard let link else { throw .Offline }
        return try await link.uncommitted()
    }

    func requestEnd() {
        endRequest += 1
    }

    func markRead() {
        guard item?.session.isUnread == true, !isOffline else { return }
        app.markRead(ref)
    }

    func loadEarlier() {
        guard hasEarlier, !isLoadingEarlier, !isOffline else { return }
        isLoadingEarlier = true
        earlierAnchor = turns.first?.id
        Task {
            await loadedEarlier()
            isLoadingEarlier = false
        }
    }

    func undoFiles(for turn: UInt64) -> Int {
        var paths = Set<String>()
        for content in turns.reversed() {
            paths.formUnion(content.outline.changes.map(\.path))
            if content.id == turn {
                return paths.count
            }
        }
        return 0
    }

    private func follow() async {
        let opened: SessionStore
        do throws(CoreError) {
            opened = try store.session(ref.session, on: ref.computer)
        } catch {
            Logger.app.error(
                "session failed to open: \(String(describing: error), privacy: .private)"
            )
            return
        }
        link = opened
        isFresh = true
        for await item in opened.feed {
            switch item {
            case .update(let update):
                await apply(update)
            case .failure(let error):
                Logger.app.error(
                    "session feed failed: \(String(describing: error), privacy: .private)"
                )
            }
        }
    }

    private func stopped() async -> Draft? {
        await perform { link throws(CoreError) in try await link.stop() }
    }

    private func undone(_ turn: UInt64, scope: UndoScope) async -> Draft? {
        await perform { link throws(CoreError) in try await link.undo(turn, scope: scope) }
    }

    private func loadedEarlier() async {
        _ = await perform { link throws(CoreError) in try await link.loadEarlier() }
    }

    private func perform<T>(_ work: (SessionStore) async throws(CoreError) -> T) async -> T? {
        guard let link else { return nil }
        do throws(CoreError) {
            return try await work(link)
        } catch {
            app.toasts.fail(error)
            return nil
        }
    }

    private func apply(_ update: TranscriptUpdate) async {
        let sources = update.turns.flatMap(\.textSources)
            .filter { parsed[$0.id]?.source != $0.text }
        let fresh = await Self.parse(sources)
        var pieces: [UInt64: [MarkdownPiece]] = [:]
        for (id, text) in fresh {
            parsed[id] = text
            pieces[id] = Markdown.pieces(text.blocks)
        }
        var known = Dictionary(uniqueKeysWithValues: (isFresh ? [] : turns).map { ($0.id, $0) })
        isFresh = false
        for id in update.removed {
            known[id] = nil
        }
        for outline in update.turns {
            let previous = known[outline.id]?.pieces ?? [:]
            let texts = Dictionary(
                uniqueKeysWithValues: outline.textSources.compactMap { source in
                    (pieces[source.id] ?? previous[source.id]).map { (source.id, $0) }
                }
            )
            known[outline.id] = TurnContent(outline: outline, pieces: texts)
        }
        turns = known.values.sorted { $0.id < $1.id }
        hasEarlier = update.hasEarlier
        isLoaded = true
        revision += 1
    }

    @concurrent
    private static func parse(_ sources: [TextSource]) async -> [UInt64: ParsedText] {
        let parser = MarkdownParser()
        return sources.reduce(into: [:]) { parsed, source in
            parsed[source.id] = ParsedText(
                source: source.text,
                blocks: parser.blocks(in: source.text),
            )
        }
    }
}
