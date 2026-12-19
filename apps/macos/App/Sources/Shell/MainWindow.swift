import DesignSystem
import MinoCore
import SwiftUI

struct MainWindow: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        HStack(spacing: 0) {
            if app.isSidebarShown {
                SidebarView()
                    .frame(width: Layout.sidebarWidth)
                    .transition(.move(edge: .leading).combined(with: .opacity))
            }
            ScreenCard()
        }
        .frame(minWidth: Layout.minimumWidth, minHeight: Layout.minimumHeight)
        .background(.mino.sidebar)
        .ignoresSafeArea()
        .overlay(alignment: .bottomTrailing) {
            ToastStack(center: app.toasts)
        }
        .background {
            WindowChrome(app: app)
        }
        .modifier(WindowSheets())
        .focusEffectDisabled()
        .font(.mino.body)
        .foregroundStyle(.mino.foreground)
    }
}

private struct ScreenCard: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        ScreenView()
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(.mino.background)
            .clipShape(.rect(cornerRadius: Radius.extraLarge))
            .overlay {
                RoundedRectangle(cornerRadius: Radius.extraLarge)
                    .strokeBorder(.mino.sidebarBorder)
            }
            .shadow(
                color: Color(nsColor: .shadowColor).opacity(Self.shadowOpacity),
                radius: 1,
                y: 1,
            )
            .padding(.vertical, Space.small)
            .padding(.trailing, Space.small)
            .padding(.leading, app.isSidebarShown ? 0 : Space.small)
    }

    private static let shadowOpacity = 0.1
}

private struct ScreenView: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        if let failure = app.failure {
            CoreFailureView(failure: failure)
        } else {
            switch app.route {
            case .newSession:
                NewSessionScreen()
            case .session(let ref):
                SessionScreen(ref: ref)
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
