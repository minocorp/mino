import AppKit
import MinoCore
import SwiftUI

extension AppModel {
    func show(_ next: Route) {
        route = next
        bringForward()
    }

    func open(_ ref: SessionRef) {
        show(.session(ref))
    }

    func bringForward() {
        window?.makeKeyAndOrderFront(nil)
        NSApp.activate()
    }

    func toggleSidebar() {
        withAnimation(.snappy(duration: Self.sidebarAnimation)) {
            isSidebarShown.toggle()
        }
    }

    func startBeside(_ item: InboxItem) {
        place = Place(host: item.host, project: item.session.project)
        show(.newSession)
    }

    func markRead(_ ref: SessionRef) {
        perform { store throws(CoreError) in
            try await store.markRead(ref)
        }
    }

    func rename(_ ref: SessionRef, to title: String) {
        renaming = nil
        let trimmed = title.trimmed
        guard !trimmed.isEmpty, trimmed != item(ref)?.session.title else { return }
        perform { store throws(CoreError) in
            try await store.rename(ref, to: trimmed)
        }
    }

    func delete(_ item: InboxItem) {
        deleting = nil
        perform { store throws(CoreError) in
            let deleted = try await store.delete(item.id)
            self.noteKept(deleted, host: item.host)
        }
    }

    func showLogs() {
        guard let store else { return }
        NSWorkspace.shared.activateFileViewerSelecting([store.logFile])
    }

    func perform(_ work: @escaping (HomeStore) async throws(CoreError) -> Void) {
        guard let store else { return }
        Task {
            do throws(CoreError) {
                try await work(store)
            } catch {
                toasts.fail(error)
            }
        }
    }

    private func noteKept(_ deleted: Deleted, host: String) {
        guard let path = deleted.keptWorktree else { return }
        let title = String(localized: .keptTitle)
        guard host == Place.localHost else {
            toasts.show(title, detail: String(localized: .keptRemote(path)))
            return
        }
        let reveal = ToastAction(label: .keptShow) {
            NSWorkspace.shared.activateFileViewerSelecting([URL(filePath: path)])
        }
        toasts.show(title, detail: String(localized: .keptLocal), action: reveal)
    }

    private static let sidebarAnimation = 0.25
}

final class SessionCache {
    private var models: [SessionRef: SessionModel] = [:]
    private var recent: [SessionRef] = []

    func model(for ref: SessionRef, make: () -> SessionModel) -> SessionModel {
        recent.removeAll { $0 == ref }
        recent.append(ref)
        if let known = models[ref] {
            return known
        }
        let model = make()
        models[ref] = model
        model.start()
        while recent.count > Self.kept {
            let old = recent.removeFirst()
            models.removeValue(forKey: old)?.close()
        }
        return model
    }

    private static let kept = 8
}

enum Versions {
    static func isOlder(_ version: String, than other: String) -> Bool {
        let left = parts(version)
        let right = parts(other)
        for (mine, theirs) in zip(left, right) where mine != theirs {
            return mine < theirs
        }
        return left.count < right.count
    }

    private static func parts(_ version: String) -> [Int] {
        version.split(separator: ".").map { Int($0.prefix { $0.isNumber }) ?? 0 }
    }
}
