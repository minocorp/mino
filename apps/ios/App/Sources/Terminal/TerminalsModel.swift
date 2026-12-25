import MinoCore
import Observation

@Observable
final class TerminalsModel {
    enum Phase: Equatable {
        case loading
        case ready
        case failed
    }

    let ref: SessionRef
    private(set) var phase = Phase.loading
    private(set) var terminals: [Terminal] = []
    private(set) var current: Terminal?
    var failure: CoreError?

    init(ref: SessionRef) {
        self.ref = ref
    }

    func load(_ store: HomeStore?) async {
        guard let store else { return }
        await load(
            list: { () async throws(CoreError) in
                try await store.terminals(in: self.ref)
            },
            create: { () async throws(CoreError) in
                try await store.openTerminal(
                    in: self.ref,
                    columns: Self.columns,
                    rows: Self.rows,
                )
            },
        )
    }

    func load(
        list: () async throws(CoreError) -> [Terminal],
        create: () async throws(CoreError) -> Terminal,
    ) async {
        phase = .loading
        do throws(CoreError) {
            terminals = try await list()
            current = terminals.first
        } catch {
            failure = error
            phase = .failed
            return
        }
        if terminals.isEmpty {
            await open(create: create)
        } else {
            phase = .ready
        }
    }

    func open(_ store: HomeStore?) async {
        guard let store else { return }
        await open { () async throws(CoreError) in
            try await store.openTerminal(
                in: self.ref,
                columns: Self.columns,
                rows: Self.rows,
            )
        }
    }

    func open(create: () async throws(CoreError) -> Terminal) async {
        if terminals.isEmpty {
            phase = .loading
        }
        do throws(CoreError) {
            let terminal = try await create()
            terminals.append(terminal)
            current = terminal
            phase = .ready
        } catch {
            failure = error
            if terminals.isEmpty {
                phase = .failed
            }
        }
    }

    func select(_ terminal: Terminal) {
        current = terminal
    }

    func close(_ terminal: Terminal, store: HomeStore?) async -> Bool {
        guard let store else { return false }
        return await close(terminal) { () async throws(CoreError) in
            try await store.closeTerminal(terminal.terminalID, on: self.ref.computer)
        }
    }

    func close(
        _ terminal: Terminal,
        remove: () async throws(CoreError) -> Void,
    ) async -> Bool {
        do throws(CoreError) {
            try await remove()
            forget(terminal)
            return terminals.isEmpty
        } catch {
            failure = error
            return false
        }
    }

    func forget(_ terminal: Terminal) {
        terminals.removeAll { $0.id == terminal.id }
        if current?.id == terminal.id {
            current = terminals.first
        }
        phase = .ready
    }

    private static let columns: UInt16 = 48
    private static let rows: UInt16 = 30
}
