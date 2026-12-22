import DesignSystem
import MinoCore
import SwiftUI

struct TopBar: View {
    let insetWidth: CGFloat
    @Environment(AppModel.self) private var app

    var body: some View {
        HStack(spacing: 0) {
            TopBarLeading()
                .frame(
                    width: app.isSidebarShown ? app.shownSidebarWidth : nil,
                    alignment: .leading,
                )
            TopBarContent(insetWidth: insetWidth)
                .padding(.trailing, Space.small)
        }
        .frame(height: Layout.topBarHeight)
        .frame(maxWidth: .infinity)
    }
}

private struct TopBarLeading: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        HStack(spacing: 2) {
            IconButton(
                symbol: "sidebar.left",
                label: app.isSidebarShown ? .menuHideSidebar : .menuShowSidebar,
            ) {
                app.toggleSidebar()
            }
            IconButton(symbol: "chevron.left", label: .menuBack) {
                app.goBack()
            }
            .disabled(!app.canGoBack)
            IconButton(symbol: "chevron.right", label: .menuForward) {
                app.goForward()
            }
            .disabled(!app.canGoForward)
            IconButton(symbol: "magnifyingglass", label: .menuSearch) {
                app.requestSearch()
            }
            Spacer(minLength: 0)
        }
        .padding(.leading, Layout.lightsClearance)
        .padding(.trailing, Space.small)
        .frame(maxHeight: .infinity)
        .background { WindowDragArea() }
    }
}

private struct TopBarContent: View {
    let insetWidth: CGFloat
    @Environment(AppModel.self) private var app

    var body: some View {
        switch app.route {
        case .newSession:
            RouteTitleBar(title: .menuNewSession, isMuted: true)
        case .settings:
            RouteTitleBar(title: .settingsTitle, isMuted: false)
        case .session(let ref):
            SessionTopBar(ref: ref, insetWidth: insetWidth)
        }
    }
}

private struct RouteTitleBar: View {
    let title: LocalizedStringResource
    let isMuted: Bool

    var body: some View {
        HStack {
            Text(title)
                .fontWeight(isMuted ? .regular : .medium)
                .foregroundStyle(isMuted ? Color.mino.mutedForeground : .mino.foreground)
                .lineLimit(1)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, Space.medium)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background { WindowDragArea() }
    }
}

private struct SessionTopBar: View {
    let ref: SessionRef
    let insetWidth: CGFloat
    @Environment(AppModel.self) private var app

    var body: some View {
        let model = app.isLoaded ? app.session(ref) : nil
        let isPanelOpen = model?.panel.isOpen == true
        let isMaximized = isPanelOpen && app.isPanelMaximized
        HStack(spacing: 0) {
            if !isMaximized {
                SessionTitleSlot(ref: ref, model: model, isPanelOpen: isPanelOpen)
                    .frame(maxWidth: .infinity)
            }
            if let model, isPanelOpen {
                PanelTabs(model: model, panel: model.panel)
                    .frame(
                        width: isMaximized
                            ? nil : app.panels.resolvedWidth(available: insetWidth)
                    )
                    .frame(maxWidth: isMaximized ? .infinity : nil)
            }
        }
        .frame(maxHeight: .infinity)
    }
}

private struct SessionTitleSlot: View {
    let ref: SessionRef
    let model: SessionModel?
    let isPanelOpen: Bool
    @Environment(AppModel.self) private var app
    @State private var isEditing = false

    var body: some View {
        HStack(spacing: Space.extraSmall + 2) {
            if let item = app.item(ref) {
                SessionBreadcrumb(item: item, isEditing: $isEditing)
                Spacer(minLength: Space.small)
                SessionMenuButton(item: item)
                if !isPanelOpen, let model {
                    IconButton(symbol: "sidebar.right", label: .menuShowPanel) {
                        model.togglePanel()
                    }
                }
            } else {
                Spacer(minLength: 0)
            }
        }
        .padding(.horizontal, Space.medium)
        .frame(maxHeight: .infinity)
        .background { WindowDragArea() }
        .onChange(of: ref) {
            isEditing = false
        }
    }
}

private struct SessionBreadcrumb: View {
    let item: InboxItem
    @Binding var isEditing: Bool
    @Environment(AppModel.self) private var app
    @State private var isHovered = false

    var body: some View {
        HStack(spacing: Space.extraSmall + 2) {
            if let project = item.project {
                Text(verbatim: project)
                    .foregroundStyle(.mino.mutedForeground)
                    .lineLimit(1)
                Text(verbatim: "/")
                    .foregroundStyle(.mino.mutedForeground.opacity(Self.slashOpacity))
                    .fixedSize()
            }
            if isEditing {
                TitleField(title: item.session.title) { title in
                    isEditing = false
                    app.rename(item.id, to: title)
                }
                .frame(maxWidth: Self.fieldWidth)
                .layoutPriority(1)
            } else {
                Button {
                    if !item.isOffline {
                        isEditing = true
                    }
                } label: {
                    Text(verbatim: item.session.title)
                        .fontWeight(.medium)
                        .lineLimit(1)
                        .padding(.horizontal, Space.extraSmall)
                        .padding(.vertical, 2)
                        .background(
                            isHovered && !item.isOffline
                                ? Color.mino.accent.opacity(Self.hoverOpacity) : .clear,
                            in: .rect(cornerRadius: Radius.small),
                        )
                }
                .buttonStyle(.plain)
                .layoutPriority(1)
                .onHover { isHovered = $0 }
                .help(Text(.sessionRename))
            }
        }
    }

    private static let slashOpacity = 0.45
    private static let hoverOpacity = 0.7
    private static let fieldWidth: CGFloat = 280
}

private struct SessionMenuButton: View {
    let item: InboxItem

    var body: some View {
        Menu {
            SessionMenu(item: item)
        } label: {
            Image(systemName: "ellipsis")
                .font(.system(size: Self.symbolSize))
                .frame(width: Layout.iconButton, height: Layout.iconButton)
        }
        .menuStyle(.button)
        .buttonStyle(.mino(.ghost, size: .icon, contour: .circle))
        .menuIndicator(.hidden)
        .foregroundStyle(.mino.mutedForeground)
        .fixedSize()
        .help(Text(.menuSession))
        .accessibilityLabel(Text(.menuSession))
    }

    private static let symbolSize: CGFloat = 13
}

struct WindowDragArea: View {
    var body: some View {
        Color.clear
            .contentShape(.rect)
            .gesture(WindowDragGesture())
            .allowsWindowActivationEvents(true)
    }
}
