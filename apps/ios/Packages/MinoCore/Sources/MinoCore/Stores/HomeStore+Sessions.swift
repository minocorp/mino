extension HomeStore {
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

    public func markUnread(_ session: SessionRef) async throws(CoreError) {
        try await CoreCall.run {
            try await core.markUnread(
                host: session.computer.rawValue,
                session: session.session.rawValue,
            )
        }
    }

    public func archive(_ session: SessionRef) async throws(CoreError) {
        try await CoreCall.run {
            try await core.archive(
                host: session.computer.rawValue,
                session: session.session.rawValue,
            )
        }
    }

    public func unarchive(_ session: SessionRef) async throws(CoreError) {
        try await CoreCall.run {
            try await core.unarchive(
                host: session.computer.rawValue,
                session: session.session.rawValue,
            )
        }
    }

    public func pin(_ session: SessionRef) async throws(CoreError) {
        try await CoreCall.run {
            try await core.pin(
                host: session.computer.rawValue,
                session: session.session.rawValue,
            )
        }
    }

    public func unpin(_ session: SessionRef) async throws(CoreError) {
        try await CoreCall.run {
            try await core.unpin(
                host: session.computer.rawValue,
                session: session.session.rawValue,
            )
        }
    }
}
