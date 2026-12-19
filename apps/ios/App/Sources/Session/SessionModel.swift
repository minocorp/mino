import Foundation
import MinoCore
import OSLog

struct TurnContent: Identifiable, Equatable {
    let outline: TurnOutline
    let texts: [UInt64: [MarkdownBlock]]

    var id: UInt64 {
        outline.id
    }
}

struct ParsedText: Sendable {
    let source: String
    let blocks: [MarkdownBlock]
}

@Observable
final class SessionModel {
    let ref: SessionRef
    private(set) var turns: [TurnContent] = []
    private(set) var hasEarlier = false
    private(set) var isLoaded = false
    private(set) var isLoadingEarlier = false
    var failure: CoreError?
    @ObservationIgnored private(set) var store: SessionStore?
    @ObservationIgnored private var parsed: [UInt64: ParsedText] = [:]
    @ObservationIgnored private var isFresh = true

    init(ref: SessionRef) {
        self.ref = ref
    }

    var question: OpenQuestion? {
        turns.last?.outline.question
    }

    var isWorking: Bool {
        guard let last = turns.last?.outline else { return false }
        return last.ending == nil && last.question == nil
    }

    func follow(_ home: HomeStore?) async {
        guard let home else { return }
        let store: SessionStore
        do throws(CoreError) {
            store = try home.session(ref.session, on: ref.computer)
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

    func send(_ draft: Draft, choice: ModelChoice) async -> Bool {
        await perform { store throws(CoreError) in
            try await store.send(draft, choice: choice)
        } != nil
    }

    func stop() async -> Draft? {
        await perform { store throws(CoreError) in
            try await store.stop()
        }
    }

    func answer(_ answers: [String], to entry: UInt64) async {
        _ = await perform { store throws(CoreError) in
            try await store.answer(answers, to: entry)
        }
    }

    func markRead() async {
        guard let store else { return }
        do {
            try await store.markRead()
        } catch {
            Logger.app.error("mark read failed: \(error.localizedDescription)")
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

nonisolated struct TextSource: Sendable {
    let id: UInt64
    let text: String
}

extension TurnOutline {
    nonisolated var textSources: [TextSource] {
        rows.flatMap { row -> [TextSource] in
            switch row {
            case .text(let id, let text):
                [TextSource(id: id, text: text)]
            case .work(_, _, let blocks):
                blocks.compactMap { block in
                    guard case .text(let id, let text) = block else { return nil }
                    return TextSource(id: id, text: text)
                }
            case .message, .steps, .asked:
                []
            }
        }
    }
}
