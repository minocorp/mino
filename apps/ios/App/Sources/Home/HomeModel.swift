import Foundation
import MinoCore
import OSLog
import SwiftUI
import UIKit

@Observable
final class HomeModel {
    private(set) var computers: [Computer] = []
    private(set) var items: [InboxItem] = []
    private(set) var archived: [InboxItem] = []
    private(set) var isLoaded = false
    private(set) var startFailure: CoreError?
    var failure: CoreError?
    var keptFolder: String?
    private(set) var store: HomeStore?
    @ObservationIgnored private var suspension: Task<Void, Never>?

    init(computers: [Computer] = [], items: [InboxItem] = []) {
        self.computers = computers
        self.items = items
        isLoaded = !computers.isEmpty
    }

    var board: HomeBoard {
        HomeBoard(items: items)
    }

    var offlineComputers: [Computer] {
        computers.filter(\.isOffline)
    }

    func follow() async {
        let store: HomeStore
        do throws(CoreError) {
            store = try HomeStore(
                directory: Self.directory,
                clientName: Self.clientName,
                clientVersion: Self.version,
                local: Self.local,
            )
        } catch {
            Logger.app.error("core failed to open: \(String(describing: error), privacy: .private)")
            startFailure = error
            return
        }
        self.store = store
        for await home in store.home() {
            computers = home.computers
            items = home.sections.flatMap(\.items)
            archived = home.archived
            isLoaded = true
        }
    }

    func resume() {
        suspension?.cancel()
        store?.resume()
    }

    func suspendLater() {
        guard let store else { return }
        suspension?.cancel()
        let activity = UIApplication.shared.beginBackgroundTask()
        suspension = Task {
            try? await Task.sleep(for: Self.timeToFinish)
            if !Task.isCancelled {
                await store.suspend()
            }
            UIApplication.shared.endBackgroundTask(activity)
        }
    }

    var seen: Set<SessionRef> {
        let connected = Set(computers.filter { $0.state == .connected }.map(\.id))
        let shown = (items + archived).filter { connected.contains($0.host) }
        return Set(shown.filter { !$0.session.isUnread }.map(\.id))
    }

    func computer(_ id: ComputerID) -> Computer? {
        computers.first { $0.computerID == id }
    }

    func item(_ ref: SessionRef) -> InboxItem? {
        items.first { $0.id == ref } ?? archived.first { $0.id == ref }
    }

    func perform(_ work: (HomeStore) async throws(CoreError) -> Void) async {
        guard let store else { return }
        do throws(CoreError) {
            try await work(store)
        } catch {
            failure = error
        }
    }

    private static var directory: URL {
        URL.applicationSupportDirectory.appending(path: "mino", directoryHint: .isDirectory)
    }

    private static var version: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
    }

    private static var local: LocalDaemon {
        #if DEBUG
        ProcessInfo.processInfo.environment["MINO_HOME"].map { .at(home: $0) } ?? .absent
        #else
        .absent
        #endif
    }

    private static let clientName = "mino-ios"
    private static let timeToFinish = Duration.seconds(20)
}
