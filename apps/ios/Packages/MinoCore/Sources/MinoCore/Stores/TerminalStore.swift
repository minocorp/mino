import Foundation

public enum TerminalFeed: Sendable {
    case snapshot(Data)
    case output(Data)
    case exited
    case failure(CoreError)
}

public struct TerminalStore: Sendable {
    public let feed: AsyncStream<TerminalFeed>
    private let link: TerminalLink

    init(core: Core, computer: ComputerID, terminal: TerminalID) throws(CoreError) {
        let (feed, continuation) = AsyncStream.makeStream(of: TerminalFeed.self)
        let listener = TerminalFeedListener(continuation: continuation)
        link = try CoreCall.make {
            try core.attachTerminal(
                host: computer.rawValue,
                id: terminal.rawValue,
                listener: listener,
            )
        }
        self.feed = feed
    }

    public func write(_ data: Data) {
        link.write(data: data)
    }

    public func resize(columns: UInt16, rows: UInt16) {
        link.resize(cols: columns, rows: rows)
    }

    public func close() {
        link.close()
    }
}

private final class TerminalFeedListener: TerminalListener {
    private let continuation: AsyncStream<TerminalFeed>.Continuation

    init(continuation: AsyncStream<TerminalFeed>.Continuation) {
        self.continuation = continuation
    }

    deinit {
        continuation.finish()
    }

    func onSnapshot(data: Data) {
        continuation.yield(.snapshot(data))
    }

    func onOutput(data: Data) {
        continuation.yield(.output(data))
    }

    func onExit() {
        continuation.yield(.exited)
        continuation.finish()
    }

    func onFailure(failure: CoreError) {
        continuation.yield(.failure(failure))
    }
}
