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
        .overlay {
            if app.isSearching {
                SearchModal()
                    .transition(.opacity)
            }
        }
        .overlay(alignment: .bottomTrailing) {
            ToastStack(center: app.toasts)
        }
        .background {
            WindowChrome(app: app)
        }
        .modifier(WindowSheets())
        .animation(.snappy(duration: Self.modalAnimation), value: app.isSearching)
        .focusEffectDisabled()
        .font(.mino.body)
        .foregroundStyle(.mino.foreground)
    }

    private static let modalAnimation = 0.16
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
            case .settings:
                SettingsScreen()
            }
        }
    }
}

private struct WindowSheets: ViewModifier {
    @Environment(AppModel.self) private var app

    func body(content: Content) -> some View {
        @Bindable var app = app
        content
            .sheet(isPresented: $app.isAddingProject) {
                AddProjectSheet()
            }
            .sheet(isPresented: $app.isShowingShortcuts) {
                ShortcutsSheet()
            }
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
