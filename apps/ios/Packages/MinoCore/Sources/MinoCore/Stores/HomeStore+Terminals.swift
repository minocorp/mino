extension HomeStore {
    public func terminals(in session: SessionRef) async throws(CoreError) -> [Terminal] {
        try await CoreCall.run {
            try await core.terminals(
                host: session.computer.rawValue,
                session: session.session.rawValue,
            )
        }
    }

    public func openTerminal(
        in session: SessionRef,
        columns: UInt16,
        rows: UInt16,
    ) async throws(CoreError) -> Terminal {
        try await CoreCall.run {
            try await core.openTerminal(
                host: session.computer.rawValue,
                session: session.session.rawValue,
                cols: columns,
                rows: rows,
            )
        }
    }

    public func closeTerminal(
        _ terminal: TerminalID,
        on computer: ComputerID,
    ) async throws(CoreError) {
        try await CoreCall.run {
            try await core.closeTerminal(host: computer.rawValue, id: terminal.rawValue)
        }
    }

    public func terminal(
        _ terminal: TerminalID,
        on computer: ComputerID,
    ) throws(CoreError) -> TerminalStore {
        try TerminalStore(core: core, computer: computer, terminal: terminal)
    }
}

extension Terminal {
    public var terminalID: TerminalID {
        TerminalID(rawValue: id)
    }
}
