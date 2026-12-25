import MinoCore

extension HomeModel {
    func leave(_ ref: SessionRef) {
        guard let item = item(ref), item.session.isUnread, item.tone != .failed else { return }
        confirm(ref)
    }

    func confirm(_ ref: SessionRef) {
        run { store throws(CoreError) in
            try await store.markRead(ref)
        }
    }

    func markUnread(_ ref: SessionRef) {
        run { store throws(CoreError) in
            try await store.markUnread(ref)
        }
    }

    func setPinned(_ isPinned: Bool, _ ref: SessionRef) {
        run { store throws(CoreError) in
            if isPinned {
                try await store.pin(ref)
            } else {
                try await store.unpin(ref)
            }
        }
    }

    func setArchived(_ isArchived: Bool, _ ref: SessionRef) {
        run { store throws(CoreError) in
            if isArchived {
                try await store.archive(ref)
            } else {
                try await store.unarchive(ref)
            }
        }
    }

    func rename(_ ref: SessionRef, to title: String) {
        guard !title.trimmed.isEmpty else { return }
        run { store throws(CoreError) in
            try await store.rename(ref, to: title.trimmed)
        }
    }

    func delete(_ ref: SessionRef) {
        run { [weak self] store throws(CoreError) in
            let deleted = try await store.delete(ref)
            self?.keptFolder = deleted.keptWorktree
        }
    }

    func checkPullRequests() async {
        let connected = computers.filter { $0.state == .connected }.map(\.computerID)
        for computer in connected {
            await checkPullRequests(on: computer)
        }
    }

    func checkPullRequests(on computer: ComputerID) async {
        await perform { store throws(CoreError) in
            try await store.checkPullRequests(on: computer)
        }
    }

    private func run(_ work: @escaping (HomeStore) async throws(CoreError) -> Void) {
        Task {
            await perform(work)
        }
    }
}
