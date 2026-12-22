import AppKit
import Foundation
import MinoCore
import OSLog

@Observable
final class AppModel {
    private(set) var computers: [Computer] = []
    private(set) var items: [InboxItem] = []
    private(set) var machine = Machine(daemon: nil, settings: nil)
    private(set) var isLoaded = false
    private(set) var failure: CoreError?
    private(set) var startFailure: CoreError?
    private(set) var isStartingLocal = false
    var history = RouteHistory()
    var route: Route {
        didSet { Preferences.set(route.stored, for: .route) }
    }
    var isSidebarShown: Bool {
        didSet { Preferences.set(isSidebarShown, for: .sidebar) }
    }
    var sidebarWidth: CGFloat {
        didSet { Preferences.set(Double(sidebarWidth), for: .sidebarWidth) }
    }
    var liveSidebarWidth: CGFloat?
    var place: Place {
        didSet { Preferences.set(place, for: .place) }
    }
    var choice: ModelChoice? {
        didSet { Preferences.set(choice?.stored, for: .choice) }
    }
    var grouping: Grouping {
        didSet { Preferences.set(grouping, for: .grouping) }
    }
    var sorting: SessionSort {
        didSet { Preferences.set(sorting, for: .sorting) }
    }
    var isSearching = false
    var isPanelMaximized = false
    var isAddingProject = false
    var settingsTab: SettingsTab?
    var renaming: SessionRef?
    var deleting: InboxItem?
    let toasts = ToastCenter()
    let drafts = DraftBook()
    let panels = PanelBook()
    let menus = MenuDeck()
    @ObservationIgnored private(set) var store: HomeStore?
    @ObservationIgnored let thumbnails = NSCache<NSString, NSImage>()
    @ObservationIgnored weak var window: NSWindow?
    @ObservationIgnored private var tasks: [Task<Void, Never>] = []
    @ObservationIgnored private var sessions = SessionCache()
    @ObservationIgnored private var attention = AttentionTracker()
    @ObservationIgnored private var gathered: [AttentionAlert] = []
    @ObservationIgnored private var restartedPID: UInt32?
    @ObservationIgnored private var hasFoundRoute = false

    init() {
        route = Route(stored: Preferences.value(.route, as: StoredRoute.self))
        isSidebarShown = Preferences.value(.sidebar, as: Bool.self) ?? true
        let storedWidth = Preferences.value(.sidebarWidth, as: Double.self).map { CGFloat($0) }
        sidebarWidth = Self.clampedSidebarWidth(storedWidth ?? Layout.sidebarWidth)
        place = Preferences.value(.place, as: Place.self) ?? .local
        choice = Preferences.value(.choice, as: StoredChoice.self)
            .flatMap(ModelChoice.init(stored:))
        grouping = Preferences.value(.grouping, as: Grouping.self) ?? .status
        sorting = Preferences.value(.sorting, as: SessionSort.self) ?? .updated
    }

    var local: Computer? {
        computers.first { $0.isLocal }
    }

    func computer(_ id: ComputerID) -> Computer? {
        computers.first { $0.computerID == id }
    }

    func item(_ ref: SessionRef) -> InboxItem? {
        items.first { $0.id == ref }
    }

    func start() {
        guard store == nil, failure == nil else { return }
        do throws(CoreError) {
            let store = try HomeStore(
                directory: Self.directory,
                clientName: Self.clientName,
                clientVersion: Self.version,
                local: .standard,
            )
            self.store = store
            tasks.append(Task { await follow(store) })
            tasks.append(Task { await followMachine(store) })
            tasks.append(Task { await startLocal() })
            tasks.append(Task { await Notices.ask() })
        } catch {
            Logger.app.error("core failed to open: \(String(describing: error), privacy: .private)")
            failure = error
        }
    }

    func session(_ ref: SessionRef) -> SessionModel? {
        guard let store else { return nil }
        return sessions.model(for: ref) {
            SessionModel(ref: ref, store: store, app: self)
        }
    }

    func startLocal() async {
        guard let store, !isStartingLocal else { return }
        isStartingLocal = true
        do throws(CoreError) {
            try await store.startLocal()
            startFailure = nil
        } catch {
            Logger.app.error(
                "daemon did not start: \(String(describing: error), privacy: .private)"
            )
            startFailure = error
        }
        isStartingLocal = false
    }

    func restartLocal() async throws(CoreError) {
        guard let store else { return }
        isStartingLocal = true
        defer { isStartingLocal = false }
        try await store.restartLocal()
    }

    func requestSearch() {
        menus.close()
        isSearching.toggle()
    }

    private func follow(_ store: HomeStore) async {
        for await home in store.home() {
            apply(home)
        }
    }

    private func followMachine(_ store: HomeStore) async {
        let computer = ComputerID(rawValue: Place.localHost)
        while !Task.isCancelled {
            for await machine in store.machine(on: computer).machine() {
                self.machine = machine
                keepDaemonCurrent()
            }
            try? await Task.sleep(for: Self.retryMachine)
        }
    }

    private func apply(_ home: Home) {
        computers = home.computers
        items = home.sections.flatMap(\.items)
            .sorted { $0.session.updatedAtMs > $1.session.updatedAtMs }
        isLoaded = true
        followRoute()
        deliver(attention.observe(items))
        let waiting = attention.waiting
        NSApp.dockTile.badgeLabel = waiting > 0 ? waiting.formatted() : nil
        keepDaemonCurrent()
    }

    private func followRoute() {
        guard let ref = route.session else { return }
        if item(ref) != nil {
            hasFoundRoute = true
            return
        }
        let isConnected = computer(ref.computer)?.state == .connected
        if hasFoundRoute || isConnected {
            hasFoundRoute = false
            history.remove(.session(ref))
            isPanelMaximized = false
            route = .newSession
        }
    }

    private func deliver(_ alerts: [AttentionAlert]) {
        guard !alerts.isEmpty else { return }
        if isInFront {
            for alert in alerts where alert.reason != .finished && alert.ref != route.session {
                toasts.show(
                    alert.title,
                    detail: Notices.said(alert.reason),
                    action: ToastAction(label: .toastOpen) { self.open(alert.ref) },
                )
            }
            return
        }
        let isFirst = gathered.isEmpty
        gathered += alerts
        guard isFirst else { return }
        Task {
            try? await Task.sleep(for: Self.gatherFor)
            let taken = gathered
            gathered = []
            await Notices.post(taken)
        }
    }

    private func keepDaemonCurrent() {
        guard let daemon = machine.daemon,
            Versions.isOlder(daemon.version, than: HomeStore.coreVersion),
            restartedPID != daemon.pid,
            local?.working == 0,
            !isStartingLocal
        else { return }
        restartedPID = daemon.pid
        Task {
            do throws(CoreError) {
                try await restartLocal()
            } catch {
                Logger.app.error(
                    "daemon restart failed: \(String(describing: error), privacy: .private)"
                )
            }
        }
    }

    private var isInFront: Bool {
        NSApp.isActive && window?.isKeyWindow == true
    }

    private static var directory: URL {
        #if DEBUG
        if let home = ProcessInfo.processInfo.environment["MINO_HOME"] {
            return URL(filePath: home, directoryHint: .isDirectory)
                .appending(path: isolatedFolder, directoryHint: .isDirectory)
        }
        #endif
        return URL.applicationSupportDirectory.appending(
            path: appFolder,
            directoryHint: .isDirectory,
        )
    }

    private static var version: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
    }

    private static let clientName = "mino-mac"
    private static let appFolder = "ai.minocorp.mino"
    private static let isolatedFolder = "mac"
    private static let gatherFor = Duration.milliseconds(1_500)
    private static let retryMachine = Duration.seconds(1)
}
