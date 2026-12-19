import Foundation

extension HomeStore {
    public static var coreVersion: String {
        MinoCore.coreVersion()
    }

    public var logFile: URL {
        URL(filePath: core.logFile())
    }

    public func machine(on computer: ComputerID) -> MachineStore {
        MachineStore(core: core, computer: computer)
    }

    public func restartLocal() async throws(CoreError) {
        try await CoreCall.run { try await core.restartLocal() }
    }

    public func addProject(
        at path: String,
        on computer: ComputerID,
    ) async throws(CoreError)
        -> Project
    {
        try await CoreCall.run { try await core.addProject(host: computer.rawValue, path: path) }
    }

    public func homeFolder(on computer: ComputerID) async throws(CoreError) -> Folder {
        try await CoreCall.run { try await core.homeFolder(host: computer.rawValue) }
    }

    public func folder(at path: String, on computer: ComputerID) async throws(CoreError) -> Folder {
        try await CoreCall.run { try await core.folder(host: computer.rawValue, path: path) }
    }

    public func createFolder(
        named name: String,
        in parent: String,
        on computer: ComputerID,
    ) async throws(CoreError) -> Folder {
        try await CoreCall.run {
            try await core.createFolder(host: computer.rawValue, parent: parent, name: name)
        }
    }

    public func agents(
        for project: String?,
        on computer: ComputerID,
    ) async throws(CoreError)
        -> [AgentCatalog]
    {
        try await CoreCall.run { try await core.agents(host: computer.rawValue, project: project) }
    }

    public func searchFiles(
        _ query: String,
        in root: FilesRoot,
        on computer: ComputerID,
    ) async throws(CoreError) -> [FileMatch] {
        try await CoreCall.run {
            try await core.searchFiles(host: computer.rawValue, root: root, query: query)
        }
    }

    public func readUpload(_ id: String, on computer: ComputerID) async throws(CoreError) -> Data {
        try await CoreCall.run { try await core.readUpload(host: computer.rawValue, id: id) }
    }

    public func rename(_ session: SessionRef, to title: String) async throws(CoreError) {
        try await CoreCall.run {
            try await core.renameSession(
                host: session.computer.rawValue,
                session: session.session.rawValue,
                title: title,
            )
        }
    }

    public func delete(_ session: SessionRef) async throws(CoreError) -> Deleted {
        try await CoreCall.run {
            try await core.deleteSession(
                host: session.computer.rawValue,
                session: session.session.rawValue,
            )
        }
    }

    public func markRead(_ session: SessionRef) async throws(CoreError) {
        try await CoreCall.run {
            try await core.markRead(
                host: session.computer.rawValue,
                session: session.session.rawValue,
            )
        }
    }
}
