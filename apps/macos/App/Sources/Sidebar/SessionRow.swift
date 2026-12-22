import DesignSystem
import MinoCore
import SwiftUI

struct SessionRow: View {
    let item: InboxItem
    let isCurrent: Bool
    let onOpen: () -> Void
    @Environment(AppModel.self) private var app
    @State private var isHovered = false

    var body: some View {
        let menuID = Self.menuID(for: item)
        let showsMenu = isHovered || app.menus.isOpen(menuID)
        ZStack(alignment: .trailing) {
            if app.renaming == item.id {
                TitleField(title: item.session.title) { title in
                    app.rename(item.id, to: title)
                }
                .padding(.horizontal, Space.small)
                .frame(height: Layout.rowHeight)
            } else {
                Button(action: onOpen) {
                    HStack(spacing: Space.small) {
                        Text(verbatim: item.session.title)
                            .fontWeight(isCurrent || isCalling ? .medium : .regular)
                            .lineLimit(1)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        if showsMenu {
                            Color.clear
                                .frame(width: Self.menuSide, height: Self.menuSide)
                        } else {
                            SessionDot(item: item)
                        }
                    }
                    .padding(.horizontal, Space.small)
                    .frame(height: Layout.rowHeight)
                }
                .buttonStyle(
                    .surface(
                        isSelected: isCurrent || app.menus.isOpen(menuID),
                        cornerRadius: Radius.medium,
                        fill: .mino.sidebarAccent,
                    )
                )
                if showsMenu {
                    RowMenuButton(item: item, menuID: menuID)
                        .padding(.trailing, Space.small)
                }
            }
        }
        .opacity(item.isOffline ? Self.offlineOpacity : 1)
        .onHover { isHovered = $0 }
        .animation(.easeOut(duration: Self.hoverAnimation), value: showsMenu)
        .contextMenu {
            SessionContextMenu(item: item)
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
        .accessibilityAddTraits(isCurrent ? .isSelected : [])
    }

    private var isCalling: Bool {
        item.session.isUnread || item.session.status == .question
    }

    private static func menuID(for item: InboxItem) -> String {
        "row-\(item.id.computer.rawValue)-\(item.id.session.rawValue)"
    }

    private static let menuSide: CGFloat = 22
    private static let offlineOpacity = 0.5
    private static let hoverAnimation = 0.1
}

private struct RowMenuButton: View {
    let item: InboxItem
    let menuID: String

    var body: some View {
        MenuTrigger(
            id: menuID,
            placement: .belowTrailing,
            contour: .circle,
            help: .menuSession,
        ) { isOpen in
            Image(systemName: "ellipsis")
                .font(.system(size: Self.symbolSize))
                .foregroundStyle(isOpen ? Color.mino.foreground : .mino.mutedForeground)
                .frame(width: Self.side, height: Self.side)
        } content: {
            SessionMenuContent(item: item)
        }
    }

    private static let side: CGFloat = 22
    private static let symbolSize: CGFloat = 12
}

struct SessionMenuContent: View {
    let item: InboxItem
    @Environment(AppModel.self) private var app

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            if !item.isOffline {
                MenuItemButton(startLabel) {
                    app.startBeside(item)
                }
                if item.session.isUnread {
                    MenuItemButton(.menuMarkRead) {
                        app.markRead(item.id)
                    }
                }
                MenuDivider()
                MenuItemButton(.sessionRename) {
                    app.renaming = item.id
                }
            }
            MenuItemButton(.sessionCopyName) {
                Clipboard.copy(item.session.title)
            }
            MenuItemButton(.sessionCopyID) {
                Clipboard.copy(item.id.session.rawValue)
            }
            if !item.isOffline {
                MenuDivider()
                MenuItemButton(.sessionDelete, isDestructive: true) {
                    app.deleting = item
                }
            }
        }
        .frame(width: Self.width)
    }

    private var startLabel: LocalizedStringResource {
        guard item.session.project != nil, let project = item.project else {
            return .menuNewSession
        }
        return .sessionNewIn(project)
    }

    private static let width: CGFloat = 188
}

struct SessionContextMenu: View {
    let item: InboxItem
    @Environment(AppModel.self) private var app

    var body: some View {
        if !item.isOffline {
            Button(startLabel) {
                app.startBeside(item)
            }
            if item.session.isUnread {
                Button(.menuMarkRead) {
                    app.markRead(item.id)
                }
            }
            Divider()
            Button(.sessionRename) {
                app.renaming = item.id
            }
        }
        Button(.sessionCopyName) {
            Clipboard.copy(item.session.title)
        }
        Button(.sessionCopyID) {
            Clipboard.copy(item.id.session.rawValue)
        }
        if !item.isOffline {
            Divider()
            Button(.sessionDelete, role: .destructive) {
                app.deleting = item
            }
        }
    }

    private var startLabel: LocalizedStringResource {
        guard item.session.project != nil, let project = item.project else {
            return .menuNewSession
        }
        return .sessionNewIn(project)
    }
}

struct TitleField: View {
    let title: String
    let onDone: (String) -> Void
    @State private var text = ""
    @State private var isDone = false
    @FocusState private var isFocused: Bool

    var body: some View {
        TextField(text: $text) {
            Text(.sessionNameField)
        }
        .textFieldStyle(.plain)
        .focused($isFocused)
        .padding(.horizontal, Space.extraSmall)
        .background(.mino.background, in: .rect(cornerRadius: Radius.small))
        .overlay {
            RoundedRectangle(cornerRadius: Radius.small)
                .strokeBorder(.mino.foreground.opacity(Self.ringOpacity))
        }
        .onSubmit { finish(text) }
        .onExitCommand { finish(title) }
        .onChange(of: isFocused) {
            if !isFocused {
                finish(text)
            }
        }
        .onAppear {
            text = title
            isFocused = true
        }
    }

    private func finish(_ chosen: String) {
        guard !isDone else { return }
        isDone = true
        onDone(chosen)
    }

    private static let ringOpacity = 0.3
}
