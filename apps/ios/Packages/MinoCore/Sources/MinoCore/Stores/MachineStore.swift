public struct MachineStore: Sendable {
    let core: Core
    let computer: ComputerID

    public func machine() -> AsyncStream<Machine> {
        let core = core
        let host = computer.rawValue
        return AsyncStream(bufferingPolicy: .bufferingNewest(1)) { continuation in
            let feed = MachineFeed(continuation: continuation)
            guard let watch = try? core.watchMachine(host: host, listener: feed) else {
                continuation.finish()
                return
            }
            continuation.onTermination = { _ in
                watch.cancel()
            }
        }
    }

    public func update(_ change: SettingsChange) async throws(CoreError) -> MachineSettings {
        try await CoreCall.run {
            try await core.updateSettings(host: computer.rawValue, change: change)
        }
    }
}

private final class MachineFeed: MachineListener {
    private let continuation: AsyncStream<Machine>.Continuation

    init(continuation: AsyncStream<Machine>.Continuation) {
        self.continuation = continuation
    }

    deinit {
        continuation.finish()
    }

    func onMachine(machine: Machine) {
        continuation.yield(machine)
    }
}
