import Foundation
import MinoCore

@Observable
final class SessionModel {
    let ref: SessionRef
    let subagent: SubagentID?
    private(set) var turns: [TurnContent] = []
    private(set) var hasEarlier = false
    private(set) var isLoaded = false
    private(set) var isLoadingEarlier = false
    private(set) var unsent: [UnsentMessage] = []
    var failure: CoreError?
    @ObservationIgnored private(set) var store: SessionStore?
    @ObservationIgnored private var parsed: [UInt64: ParsedText] = [:]
    @ObservationIgnored private var isFresh = true

    init(ref: SessionRef, subagent: SubagentID? = nil) {
        self.ref = ref
        self.subagent = subagent
    }

    var question: OpenQuestion? {
        turns.last?.outline.question
    }

    var runningStep: Step? {
        turns.last?.outline.running?.step
    }

    var workingSince: Date? {
        guard let turn = turns.last?.outline, turn.ending == nil else { return nil }
        return Date(milliseconds: turn.startedAtMs)
    }

    func follow(_ home: HomeStore?) async {
        guard let home else { return }
        let store: SessionStore
        do throws(CoreError) {
            store = try open(in: home)
        } catch {
            failure = error
            return
        }
        self.store = store
        isFresh = true
        for await item in store.feed {
            switch item {
            case .update(let update):
                await apply(update)
            case .failure(let error):
                failure = error
            }
        }
        store.close()
    }

    func send(_ draft: Draft, choice: ModelChoice, delivery: SendDelivery) async {
        let message = OutgoingMessage(
            key: SendKey(rawValue: UUID().uuidString),
            draft: draft,
            choice: choice,
            delivery: delivery,
        )
        unsent.append(UnsentMessage(message: message))
        await deliver(message)
    }

    func resend(_ unsentMessage: UnsentMessage) async {
        guard let index = unsent.firstIndex(where: { $0.id == unsentMessage.id }) else { return }
        unsent[index].failure = nil
        await deliver(unsentMessage.message)
    }

    func discard(_ message: UnsentMessage) {
        unsent.removeAll { $0.id == message.id }
    }

    func stop() async -> Draft? {
        await perform { store throws(CoreError) in
            try await store.stop()
        }
    }

    func answer(_ answers: [String], to entry: UInt64) async -> Bool {
        await perform { store throws(CoreError) in
            try await store.answer(answers, to: entry)
        } != nil
    }

    func undo(_ turn: UInt64, scope: UndoScope) async -> Draft? {
        await perform { store throws(CoreError) in
            try await store.undo(turn, scope: scope)
        }
    }

    func cancelQueued(_ message: QueuedMessage) async -> Bool {
        await perform { store throws(CoreError) in
            try await store.cancelQueued(message)
        } != nil
    }

    func changedFiles(since turn: UInt64) -> Int {
        let changes = turns.filter { $0.id >= turn }.flatMap(\.outline.changes)
        return Set(changes.map(\.path)).count
    }

    func picture(_ image: ShownImage) async -> Picture? {
        guard let store else { return nil }
        return await Picture.load(image) { () async throws(CoreError) in
            try await store.image(image)
        }
    }

    func loadEarlier() async {
        guard !isLoadingEarlier else { return }
        isLoadingEarlier = true
        _ = await perform { store throws(CoreError) in
            try await store.loadEarlier()
        }
        isLoadingEarlier = false
    }

    private func open(in home: HomeStore) throws(CoreError) -> SessionStore {
        guard let subagent else { return try home.session(ref) }
        return try home.subagent(subagent, of: ref)
    }

    private func deliver(_ message: OutgoingMessage) async {
        guard let store else {
            fail(message, with: .Offline)
            return
        }
        do throws(CoreError) {
            try await store.send(message)
            unsent.removeAll { $0.id == message.key }
        } catch {
            fail(message, with: error)
        }
    }

    private func fail(_ message: OutgoingMessage, with error: CoreError) {
        guard let index = unsent.firstIndex(where: { $0.id == message.key }) else { return }
        unsent[index].failure = error
    }

    private func perform<T>(_ work: (SessionStore) async throws(CoreError) -> T) async -> T? {
        guard let store else { return nil }
        do throws(CoreError) {
            return try await work(store)
        } catch {
            failure = error
            return nil
        }
    }

    private func apply(_ update: TranscriptUpdate) async {
        let sources = update.turns.flatMap(\.textSources)
            .filter { parsed[$0.id]?.source != $0.text }
        let fresh = await Self.parse(sources)
        parsed.merge(fresh) { $1 }
        var known = Dictionary(uniqueKeysWithValues: (isFresh ? [] : turns).map { ($0.id, $0) })
        isFresh = false
        for id in update.removed {
            known[id] = nil
        }
        for outline in update.turns {
            let texts = Dictionary(
                uniqueKeysWithValues: outline.textSources.compactMap { source in
                    parsed[source.id].map { (source.id, $0.blocks) }
                }
            )
            known[outline.id] = TurnContent(outline: outline, texts: texts)
        }
        turns = known.values.sorted { $0.id < $1.id }
        hasEarlier = update.hasEarlier
        isLoaded = true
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
