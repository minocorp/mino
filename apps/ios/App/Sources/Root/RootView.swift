import DesignSystem
import MinoCore
import SwiftUI

struct RootView: View {
    @Environment(HomeModel.self) private var home
    @State private var pendingURL: URL?
    @State private var isAddingLink = false

    var body: some View {
        @Bindable var home = home
        Group {
            if let failure = home.startFailure {
                ContentUnavailableView {
                    Label(.coreFailureTitle, systemImage: "exclamationmark.triangle")
                } description: {
                    Text(verbatim: failure.message)
                }
            } else if home.isLoaded, home.computers.isEmpty {
                WelcomeView()
            } else {
                MainView()
            }
        }
        .failureAlert($home.failure)
        .overlay {
            if isAddingLink {
                ProgressView()
                    .padding(Space.large)
                    .glassEffect(.regular, in: .rect(cornerRadius: Radius.extraLarge))
            }
        }
        .onOpenURL { url in
            pendingURL = url
        }
        .task(id: linkKey) {
            await openPendingLink()
        }
    }

    private var linkKey: LinkFollowKey {
        LinkFollowKey(url: pendingURL, hasStore: home.store != nil)
    }

    private func openPendingLink() async {
        guard let url = pendingURL, let store = home.store else { return }
        pendingURL = nil
        guard let address = ScannedCode.address(in: url) else {
            home.failure = .InvalidAddress
            return
        }
        isAddingLink = true
        defer { isAddingLink = false }
        do throws(CoreError) {
            _ = try await store.addComputer(address: address)
        } catch {
            home.failure = error
        }
    }
}

private struct LinkFollowKey: Equatable {
    let url: URL?
    let hasStore: Bool
}

private struct SessionFollowKey: Equatable {
    let ref: SessionRef?
    let hasStore: Bool
}

private struct MainView: View {
    @Environment(HomeModel.self) private var home
    @Environment(NavigationModel.self) private var navigation
    @Namespace private var space

    var body: some View {
        @Bindable var navigation = navigation
        NavigationStack(path: $navigation.path) {
            HomeView(space: space)
                .navigationDestination(for: Route.self) { route in
                    Destination(route: route, space: space)
                }
        }
        .alert(
            Text(.sessionKeptTitle),
            isPresented: isShowingKept,
            presenting: home.keptFolder,
        ) { _ in
            Button(role: .close) {}
        } message: { folder in
            Text(.sessionKeptMessage(folder))
        }
        .task(id: followKey) {
            await navigation.session?.follow(home.store)
        }
        .onChange(of: navigation.session?.ref) { left, _ in
            guard let left else { return }
            home.leave(left)
        }
        .onChange(of: openItem) { shown, current in
            guard let shown, current == nil else { return }
            navigation.close(shown)
        }
    }

    private var followKey: SessionFollowKey {
        SessionFollowKey(ref: navigation.session?.ref, hasStore: home.store != nil)
    }

    private var openItem: SessionRef? {
        navigation.session.flatMap { home.item($0.ref)?.id }
    }

    private var isShowingKept: Binding<Bool> {
        Binding {
            home.keptFolder != nil
        } set: { isShown in
            guard !isShown else { return }
            home.keptFolder = nil
        }
    }
}

private struct Destination: View {
    let route: Route
    let space: Namespace.ID
    @Environment(NavigationModel.self) private var navigation

    var body: some View {
        switch route {
        case .session(let ref):
            if let session = navigation.session, session.ref == ref {
                SessionView(model: session)
                    .id(ref)
                    .navigationTransition(.zoom(sourceID: ref, in: space))
            }
        case .subagent(let id, let name):
            if let session = navigation.session {
                SubagentView(ref: session.ref, subagent: id, name: name)
            }
        case .review(let scope):
            if let session = navigation.session {
                ReviewView(session: session, scope: scope)
            }
        case .terminal:
            if let session = navigation.session {
                TerminalsView(ref: session.ref)
            }
        case .search:
            SearchView()
        case .computers:
            ComputersView()
        case .computer(let id):
            ComputerView(id: id)
        }
    }
}

#Preview {
    RootView()
        .environment(HomeModel(computers: [Sample.computer], items: Sample.items))
        .environment(NavigationModel())
        .environment(ComposersModel())
        .environment(AlertsModel())
}
