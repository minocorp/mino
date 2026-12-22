import DesignSystem
import MinoCore
import SwiftUI

struct MainWindow: View {
    @Environment(AppModel.self) private var app
    @State private var insetWidth: CGFloat = 0

    var body: some View {
        VStack(spacing: 0) {
            TopBar(insetWidth: insetWidth)
            HStack(spacing: 0) {
                if app.isSidebarShown {
                    SidebarView()
                        .frame(width: app.shownSidebarWidth)
                        .overlay(alignment: .trailing) {
                            SidebarResizeEdge()
                        }
                        .transition(.move(edge: .leading).combined(with: .opacity))
                }
                ScreenCard(insetWidth: $insetWidth)
            }
        }
        .frame(minWidth: Layout.minimumWidth, minHeight: Layout.minimumHeight)
        .background(.mino.sidebar)
        .ignoresSafeArea()
        .coordinateSpace(name: MenuDeck.space)
        .onGeometryChange(for: CGSize.self) {
            $0.size
        } action: {
            app.menus.windowSize = $0
        }
        .overlay {
            WindowOverlays()
        }
        .overlay(alignment: .bottomTrailing) {
            ToastStack(center: app.toasts)
        }
        .background {
            WindowChrome(app: app)
        }
        .modifier(WindowAlerts())
        .focusEffectDisabled()
        .font(.mino.body)
        .foregroundStyle(.mino.foreground)
    }
}

private struct WindowOverlays: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        ZStack {
            MenuOverlay()
            if app.isSearching {
                SearchModal()
                    .transition(.opacity)
            }
            if app.isAddingProject {
                AddProjectModal()
                    .transition(.opacity)
            }
            if let tab = app.settingsTab {
                SettingsModal(initialTab: tab)
                    .transition(.opacity)
            }
        }
        .animation(.snappy(duration: Self.animation), value: app.isSearching)
        .animation(.snappy(duration: Self.animation), value: app.isAddingProject)
        .animation(.snappy(duration: Self.animation), value: app.settingsTab != nil)
    }

    private static let animation = 0.14
}

private struct ScreenCard: View {
    @Binding var insetWidth: CGFloat
    @Environment(AppModel.self) private var app

    var body: some View {
        ScreenView(insetWidth: insetWidth)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(.mino.background)
            .clipShape(.rect(cornerRadius: Layout.insetCorner))
            .overlay {
                RoundedRectangle(cornerRadius: Layout.insetCorner)
                    .strokeBorder(.mino.border)
            }
            .onGeometryChange(for: CGFloat.self) {
                $0.size.width
            } action: {
                insetWidth = $0
            }
            .padding(.bottom, Space.small)
            .padding(.trailing, Space.small)
            .padding(.leading, app.isSidebarShown ? 0 : Space.small)
    }
}

private struct ScreenView: View {
    let insetWidth: CGFloat
    @Environment(AppModel.self) private var app

    var body: some View {
        if let failure = app.failure {
            CoreFailureView(failure: failure)
        } else {
            switch app.route {
            case .newSession:
                NewSessionScreen()
            case .session(let ref):
                SessionScreen(ref: ref, insetWidth: insetWidth)
                    .id(ref)
            }
        }
    }
}

private struct WindowAlerts: ViewModifier {
    @Environment(AppModel.self) private var app

    func body(content: Content) -> some View {
        content
            .alert(
                Text(.deleteTitle),
                isPresented: Binding {
                    app.deleting != nil
                } set: {
                    if !$0 { app.deleting = nil }
                },
                presenting: app.deleting,
            ) { item in
                Button(.deleteConfirm, role: .destructive) {
                    app.delete(item)
                }
                Button(.cancel, role: .cancel) {}
            } message: { item in
                Text(DeleteText.message(for: item.session))
            }
    }
}

enum DeleteText {
    static func message(for session: Session) -> LocalizedStringResource {
        let isWorking = session.status == .working
        let title = session.title
        switch (isWorking, session.worktreeBranch != nil) {
        case (false, false):
            return .deleteIdle(title)
        case (true, false):
            return .deleteWorking(title)
        case (false, true):
            return .deleteIdleWorktree(title)
        case (true, true):
            return .deleteWorkingWorktree(title)
        }
    }
}

private struct CoreFailureView: View {
    let failure: CoreError

    var body: some View {
        VStack(spacing: Space.small) {
            Text(.coreFailureTitle)
                .font(.mino.title)
            Text(verbatim: failure.message)
                .foregroundStyle(.mino.mutedForeground)
        }
        .multilineTextAlignment(.center)
        .padding(Space.extraLarge)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
