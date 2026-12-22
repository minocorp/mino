import MinoCore
import OSLog

extension SessionModel {
    var panel: SessionPanel {
        app.panels.panel(ref)
    }

    var branch: String? {
        guard let item else { return nil }
        if let branch = item.session.worktreeBranch {
            return branch
        }
        return app.computer(ref.computer)?.projects
            .first { $0.id == item.session.project }?
            .branch
    }

    var hostName: String {
        item?.hostName ?? app.computer(ref.computer)?.name ?? ref.computer.rawValue
    }

    func togglePanel() {
        changePanel { $0.toggle() }
    }

    func review(_ target: ReviewTarget?) {
        changePanel { panel in
            if let target {
                panel.showChanges(turn: target.turn, path: target.path)
            } else {
                panel.stopReviewing()
            }
        }
    }

    func showAllChanges() {
        changePanel { $0.showChanges(turn: nil, path: nil) }
    }

    func pickTab(_ index: Int) {
        changePanel { $0.pick(index) }
    }

    func closeTab(_ index: Int) {
        let tabs = panel.tabs
        if tabs.indices.contains(index), case .terminal(let id, _) = tabs[index] {
            Task { await closeTerminal(id) }
        }
        changePanel { $0.close(index) }
    }

    func openTerminal() {
        guard !isOffline else { return }
        Task { await openedTerminal() }
    }

    func forget(terminal id: String) {
        changePanel { $0.drop(terminal: id) }
    }

    func syncTerminals() async {
        do throws(CoreError) {
            let terminals = try await store.terminals(in: ref)
            changePanel { $0.keep(terminals) }
        } catch {
            Logger.app.error(
                "terminals failed to load: \(String(describing: error), privacy: .private)"
            )
        }
    }

    func terminal(_ id: String) throws(CoreError) -> TerminalStore {
        try store.terminal(TerminalID(rawValue: id), on: ref.computer)
    }

    private func changePanel(_ change: (inout SessionPanel) -> Void) {
        app.panels.change(ref, change)
        if !app.panels.panel(ref).isOpen {
            app.isPanelMaximized = false
        }
    }

    private func openedTerminal() async {
        do throws(CoreError) {
            let terminal = try await store.openTerminal(
                in: ref,
                columns: Self.newColumns,
                rows: Self.newRows,
            )
            changePanel { $0.add(terminal) }
        } catch .Unsupported {
            app.toasts.show(String(localized: .terminalsNeedUpdate(hostName)))
        } catch {
            app.toasts.fail(error)
        }
    }

    private func closeTerminal(_ id: String) async {
        do throws(CoreError) {
            try await store.closeTerminal(TerminalID(rawValue: id), on: ref.computer)
        } catch {
            Logger.app.error(
                "terminal failed to close: \(String(describing: error), privacy: .private)"
            )
        }
    }

    private static let newColumns: UInt16 = 80
    private static let newRows: UInt16 = 24
}
