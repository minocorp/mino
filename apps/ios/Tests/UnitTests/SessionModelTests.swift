import MinoCore
import Testing

@testable import Mino

struct SessionModelTests {
    @Test func `incremental streaming appends markdown blocks as text grows`() async throws {
        let model = SessionModel(ref: makeRef())
        let first = makeTurn(id: 1, textID: 10, text: "# Heading\n\nFirst", ending: nil)
        let second = makeTurn(
            id: 1,
            textID: 10,
            text: "# Heading\n\nFirst paragraph.\n\nSecond paragraph.",
            ending: nil,
        )

        await model.apply(TranscriptUpdate(turns: [first], removed: [], hasEarlier: false))
        let initialCount = try #require(model.turns.first?.texts[10]).count

        await model.apply(TranscriptUpdate(turns: [second], removed: [], hasEarlier: false))
        let grownBlocks = try #require(model.turns.first?.texts[10])

        #expect(initialCount == 2)
        #expect(grownBlocks.count == 3)
        #expect(model.parsedTextCount == 1)
    }

    @Test func `non-monotonic text replacement re-parses cleanly`() async throws {
        let model = SessionModel(ref: makeRef())
        let first = makeTurn(id: 1, textID: 10, text: "First\n\nSecond\n\nThird", ending: nil)
        let replaced = makeTurn(id: 1, textID: 10, text: "Only one paragraph.", ending: nil)

        await model.apply(TranscriptUpdate(turns: [first], removed: [], hasEarlier: false))
        await model.apply(TranscriptUpdate(turns: [replaced], removed: [], hasEarlier: false))

        let blocks = try #require(model.turns.first?.texts[10])
        #expect(blocks.count == 1)
    }

    @Test func `finishing a turn finalizes parsed markdown blocks`() async throws {
        let model = SessionModel(ref: makeRef())
        let code = "```swift\nlet value = 1\n```"
        let streaming = makeTurn(id: 1, textID: 10, text: code, ending: nil)
        let finished = makeTurn(id: 1, textID: 10, text: code, ending: .done(durationMs: 1_000))

        await model.apply(TranscriptUpdate(turns: [streaming], removed: [], hasEarlier: false))
        await model.apply(TranscriptUpdate(turns: [finished], removed: [], hasEarlier: false))

        let blocks = try #require(model.turns.first?.texts[10])
        #expect(blocks.count == 1)
    }

    @Test func `removing turns prunes stale entries from the markdown cache`() async {
        let model = SessionModel(ref: makeRef())
        let first = makeTurn(id: 1, textID: 10, text: "Turn one", ending: .done(durationMs: 500))
        let second = makeTurn(id: 2, textID: 20, text: "Turn two", ending: .done(durationMs: 500))

        await model.apply(
            TranscriptUpdate(turns: [first, second], removed: [], hasEarlier: false)
        )
        #expect(model.turns.count == 2)
        #expect(model.parsedTextCount == 2)

        await model.apply(TranscriptUpdate(turns: [], removed: [1], hasEarlier: false))

        #expect(model.turns.map(\.id) == [2])
        #expect(model.parsedTextCount == 1)
    }

    private func makeRef() -> SessionRef {
        SessionRef(
            computer: ComputerID(rawValue: "mac"),
            session: SessionID(rawValue: "session-1"),
        )
    }

    private func makeTurn(
        id: UInt64,
        textID: UInt64,
        text: String,
        ending: Ending?,
    ) -> TurnOutline {
        TurnOutline(
            id: id,
            startedAtMs: 0,
            wokenBy: nil,
            rows: [.text(id: textID, text: text)],
            waiting: [],
            running: nil,
            question: nil,
            ending: ending,
            showsStopped: false,
            changes: [],
        )
    }
}
