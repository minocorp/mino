import AppKit
import MinoCore
import SwiftUI

extension AppModel {
    var shownSidebarWidth: CGFloat {
        Self.clampedSidebarWidth(liveSidebarWidth ?? sidebarWidth)
    }

    var canGoBack: Bool {
        history.canGoBack
    }

    var canGoForward: Bool {
        history.canGoForward
    }

    static func clampedSidebarWidth(_ width: CGFloat) -> CGFloat {
        min(max(width, Layout.sidebarMinWidth), Layout.sidebarMaxWidth).rounded()
    }

    func show(_ next: Route) {
        menus.close()
        if next != route {
            history.push(route)
            isPanelMaximized = false
            route = next
        }
        bringForward()
    }

    func goBack() {
        menus.close()
        guard let previous = history.goBack(from: route) else { return }
        isPanelMaximized = false
        route = previous
    }

    func goForward() {
        menus.close()
        guard let next = history.goForward(from: route) else { return }
        isPanelMaximized = false
        route = next
    }

    func openSettings(_ tab: SettingsTab = .computer) {
        menus.close()
        isSearching = false
        isAddingProject = false
        settingsTab = tab
    }

    func openAddProject() {
        menus.close()
        isSearching = false
        settingsTab = nil
        if computers.count <= 1, let host = local, !host.isOffline {
            pickLocalProjects(on: host)
        } else {
            isAddingProject = true
        }
    }

    func pickLocalProjects(on host: Computer, onAdded: (() -> Void)? = nil) {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.canCreateDirectories = true
        panel.allowsMultipleSelection = true
        guard panel.runModal() == .OK, !panel.urls.isEmpty else { return }
        let paths = panel.urls.map { $0.path(percentEncoded: false) }
        addProjects(paths: paths, on: host, onAdded: onAdded)
    }

    func addProjects(paths: [String], on host: Computer, onAdded: (() -> Void)? = nil) {
        guard let store, !paths.isEmpty else { return }
        Task {
            var lastProject: Project?
            do throws(CoreError) {
                for path in paths {
                    lastProject = try await store.addProject(at: path, on: host.computerID)
                }
                if let lastProject {
                    place = Place(host: host.id, project: lastProject.id)
                    show(.newSession)
                }
                onAdded?()
            } catch {
                toasts.fail(error)
            }
        }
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

    func resizeSidebar(_ width: CGFloat) {
        let clamped = Self.clampedSidebarWidth(width)
        liveSidebarWidth = nil
        if clamped != sidebarWidth {
            sidebarWidth = clamped
        }
    }

    func togglePanelMaximized() {
        withAnimation(.snappy(duration: Self.sidebarAnimation)) {
            isPanelMaximized.toggle()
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

struct RouteHistory {
    private var back: [Route] = []
    private var forward: [Route] = []

    var canGoBack: Bool {
        !back.isEmpty
    }

    var canGoForward: Bool {
        !forward.isEmpty
    }

    mutating func push(_ current: Route) {
        back.append(current)
        if back.count > Self.limit {
            back.removeFirst()
        }
        forward.removeAll()
    }

    mutating func goBack(from current: Route) -> Route? {
        guard let previous = back.popLast() else { return nil }
        forward.append(current)
        return previous
    }

    mutating func goForward(from current: Route) -> Route? {
        guard let next = forward.popLast() else { return nil }
        back.append(current)
        return next
    }

    mutating func remove(_ route: Route) {
        back.removeAll { $0 == route }
        forward.removeAll { $0 == route }
    }

    private static let limit = 50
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
