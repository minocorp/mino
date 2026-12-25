extension HomeStore {
    public func machine(on computer: ComputerID) -> MachineStore {
        MachineStore(core: core, computer: computer)
    }

    public func addProject(
        at path: String,
        on computer: ComputerID,
    ) async throws(CoreError)
        -> Project
    {
        try await CoreCall.run { try await core.addProject(host: computer.rawValue, path: path) }
    }

    public func removeProject(
        _ project: String,
        from computer: ComputerID,
    ) async throws(CoreError) {
        try await CoreCall.run {
            try await core.removeProject(computer: computer.rawValue, project: project)
        }
    }

    public func checkPullRequests(on computer: ComputerID) async throws(CoreError) {
        try await CoreCall.run {
            try await core.checkPullRequests(computer: computer.rawValue)
        }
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
}
