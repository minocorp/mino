import MinoCore
import Observation

@Observable
final class TerminalsModel {
    let ref: SessionRef
    private(set) var terminals: [Terminal] = []
    private(set) var current: Terminal?
    var failure: CoreError?

    init(ref: SessionRef) {
        self.ref = ref
    }

    func load(_ store: HomeStore?) async {
        guard let store else { return }
        do throws(CoreError) {
            terminals = try await store.terminals(in: ref)
            current = terminals.first
        } catch {
            failure = error
            return
        }
        if terminals.isEmpty {
            await open(store)
        }
    }

    func open(_ store: HomeStore?) async {
        guard let store else { return }
        do throws(CoreError) {
            let terminal = try await store.openTerminal(
                in: ref,
                columns: Self.columns,
                rows: Self.rows,
            )
            terminals.append(terminal)
            current = terminal
        } catch {
            failure = error
        }
    }

    func select(_ terminal: Terminal) {
        current = terminal
    }

    func close(_ terminal: Terminal, store: HomeStore?) async {
        guard let store else { return }
        do throws(CoreError) {
            try await store.closeTerminal(terminal.terminalID, on: ref.computer)
            forget(terminal)
        } catch {
            failure = error
        }
    }

    func forget(_ terminal: Terminal) {
        terminals.removeAll { $0.id == terminal.id }
        if current?.id == terminal.id {
            current = terminals.first
        }
    }

    private static let columns: UInt16 = 48
    private static let rows: UInt16 = 30
}
