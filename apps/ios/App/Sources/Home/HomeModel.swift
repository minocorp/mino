import Foundation
import MinoCore
import OSLog
import SwiftUI

@Observable
final class HomeModel {
    private(set) var computers: [Computer] = []
    private(set) var sections: [InboxSection] = []
    private(set) var isLoaded = false
    private(set) var failure: CoreError?
    @ObservationIgnored private(set) var store: HomeStore?

    init(computers: [Computer] = [], sections: [InboxSection] = []) {
        self.computers = computers
        self.sections = sections
        isLoaded = !computers.isEmpty
    }

    var workingCount: Int {
        computers.reduce(0) { $0 + Int($1.working) }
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
            failure = error
            return
        }
        self.store = store
        for await home in store.home() {
            computers = home.computers
            sections = home.sections
            isLoaded = true
        }
    }

    func follow(_ phase: ScenePhase) {
        guard let store else { return }
        switch phase {
        case .active:
            store.resume()
        case .background:
            Task {
                await store.suspend()
            }
        case .inactive:
            break
        @unknown default:
            break
        }
    }

    func computer(_ id: ComputerID) -> Computer? {
        computers.first { $0.computerID == id }
    }

    func item(_ ref: SessionRef) -> InboxItem? {
        sections.lazy.flatMap(\.items).first { $0.id == ref }
    }

    func sections(matching query: String) -> [InboxSection] {
        let words = query.trimmingCharacters(in: .whitespaces)
        guard !words.isEmpty else { return sections }
        return sections.compactMap { section in
            let items = section.items.filter { $0.matches(words) }
            return items.isEmpty ? nil : InboxSection(attention: section.attention, items: items)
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
}

extension InboxItem {
    func matches(_ words: String) -> Bool {
        [session.title, project ?? "", hostName].contains { $0.localizedStandardContains(words) }
    }

    var place: String {
        [project, hostName].compactMap(\.self).filter { !$0.isEmpty }.joined(separator: " · ")
    }
}
