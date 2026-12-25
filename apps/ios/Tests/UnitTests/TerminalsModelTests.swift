import MinoCore
import Testing

@testable import Mino

struct TerminalsModelTests {
    @Test func `initial phase is loading`() {
        let model = TerminalsModel(ref: makeRef())

        #expect(model.phase == .loading)
        #expect(model.current == nil)
    }

    @Test func `loading existing terminals transitions to ready and selects the first`() async {
        let model = TerminalsModel(ref: makeRef())
        let first = makeTerminal(id: "t1", number: 1)
        let second = makeTerminal(id: "t2", number: 2)

        await model.load(
            list: { [first, second] },
            create: { makeTerminal(id: "unused", number: 3) },
        )

        #expect(model.phase == .ready)
        #expect(model.terminals == [first, second])
        #expect(model.current == first)
    }

    @Test func `loading an empty list opens a new terminal`() async {
        let model = TerminalsModel(ref: makeRef())
        let created = makeTerminal(id: "t1", number: 1)

        await model.load(
            list: { [] },
            create: { created },
        )

        #expect(model.phase == .ready)
        #expect(model.terminals == [created])
        #expect(model.current == created)
    }

    @Test func `load failure transitions to failed and records error`() async {
        let model = TerminalsModel(ref: makeRef())

        await model.load(
            list: { () async throws(CoreError) in
                throw .Offline
            },
            create: { makeTerminal(id: "unused", number: 1) },
        )

        #expect(model.phase == .failed)
        #expect(model.failure == .Offline)
        #expect(model.current == nil)
    }

    @Test func `forgetting the last terminal stays ready with no current terminal`() async {
        let model = TerminalsModel(ref: makeRef())
        let only = makeTerminal(id: "t1", number: 1)
        await model.load(list: { [only] }, create: { only })

        model.forget(only)

        #expect(model.phase == .ready)
        #expect(model.terminals.isEmpty)
        #expect(model.current == nil)
    }

    @Test func `closing the last terminal reports dismissal while keeping another selects next`()
        async
    {
        let model = TerminalsModel(ref: makeRef())
        let first = makeTerminal(id: "t1", number: 1)
        let second = makeTerminal(id: "t2", number: 2)
        await model.load(list: { [first, second] }, create: { first })

        let closedFirst = await model.close(first) {}
        #expect(!closedFirst)
        #expect(model.current == second)

        let closedLast = await model.close(second) {}
        #expect(closedLast)
        #expect(model.terminals.isEmpty)
    }

    @Test func `open failure when empty transitions to failed`() async {
        let model = TerminalsModel(ref: makeRef())

        await model.open { () async throws(CoreError) in
            throw .TimedOut
        }

        #expect(model.phase == .failed)
        #expect(model.failure == .TimedOut)
    }

    private func makeRef() -> SessionRef {
        SessionRef(
            computer: ComputerID(rawValue: "mac"),
            session: SessionID(rawValue: "session-1"),
        )
    }

    private func makeTerminal(id: String, number: UInt32) -> Terminal {
        Terminal(id: id, session: "session-1", number: number)
    }
}
