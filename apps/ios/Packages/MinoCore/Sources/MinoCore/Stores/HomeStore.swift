import Foundation

public struct HomeStore: Sendable {
    let core: Core

    public init(
        directory: URL,
        clientName: String,
        clientVersion: String,
        local: LocalDaemon,
    ) throws(CoreError) {
        let config = CoreConfig(
            dataDir: directory.path(percentEncoded: false),
            clientName: clientName,
            clientVersion: clientVersion,
            local: local,
        )
        core = try CoreCall.make { try Core(config: config) }
    }

    public func home() -> AsyncStream<Home> {
        let core = core
        return AsyncStream(bufferingPolicy: .bufferingNewest(1)) { continuation in
            let watch = core.watchHome(listener: HomeFeed(continuation: continuation))
            continuation.onTermination = { _ in
                watch.cancel()
            }
        }
    }

    public func session(_ ref: SessionRef) throws(CoreError) -> SessionStore {
        try SessionStore(core: core, ref: ref, subagent: nil)
    }

    public func subagent(
        _ subagent: SubagentID,
        of ref: SessionRef,
    ) throws(CoreError)
        -> SessionStore
    {
        try SessionStore(core: core, ref: ref, subagent: subagent)
    }

    public func addComputer(address: String) async throws(CoreError) -> ComputerID {
        let id = try await CoreCall.run { try await core.addComputer(address: address) }
        return ComputerID(rawValue: id)
    }

    public func startLocal() async throws(CoreError) {
        try await CoreCall.run { try await core.startLocal() }
    }

    public func removeComputer(_ computer: ComputerID) {
        core.removeComputer(host: computer.rawValue)
    }

    public func resume() {
        core.resume()
    }

    public func suspend() async {
        await core.suspend()
    }

    public func startSession(
        _ request: StartRequest,
        on computer: ComputerID,
    )
        async throws(CoreError) -> SessionRef
    {
        let session = try await CoreCall.run {
            try await core.startSession(host: computer.rawValue, request: request)
        }
        return SessionRef(computer: computer, session: SessionID(rawValue: session.id))
    }

    public func branches(
        of project: String,
        on computer: ComputerID,
    ) async throws(CoreError)
        -> [String]
    {
        try await CoreCall.run {
            try await core.branches(host: computer.rawValue, project: project)
        }
    }

    public func upload(
        _ upload: Upload,
        to computer: ComputerID,
    ) async throws(CoreError)
        -> Attachment
    {
        try await CoreCall.run {
            try await core.upload(
                host: computer.rawValue,
                name: upload.name,
                mediaType: upload.mediaType,
                data: upload.data,
            )
        }
    }
}

public struct Upload: Sendable {
    public let name: String
    public let mediaType: String
    public let data: Data

    public init(name: String, mediaType: String, data: Data) {
        self.name = name
        self.mediaType = mediaType
        self.data = data
    }
}

private final class HomeFeed: HomeListener {
    private let continuation: AsyncStream<Home>.Continuation

    init(continuation: AsyncStream<Home>.Continuation) {
        self.continuation = continuation
    }

    deinit {
        continuation.finish()
    }

    func onHome(home: Home) {
        continuation.yield(home)
    }
}
