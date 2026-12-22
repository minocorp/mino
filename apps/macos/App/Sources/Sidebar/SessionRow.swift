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
        HStack(spacing: Space.small) {
            if app.renaming == item.id {
                TitleField(title: item.session.title) { title in
                    app.rename(item.id, to: title)
                }
            } else {
                Text(verbatim: item.session.title)
                    .fontWeight(isCurrent || isCalling ? .medium : .regular)
                    .lineLimit(1)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if isHovered {
                    RowMenuButton(item: item)
                } else {
                    SessionDot(item: item)
                }
            }
        }
        .padding(.horizontal, Space.small)
        .frame(height: Layout.rowHeight)
        .background(fill, in: .rect(cornerRadius: Radius.medium))
        .opacity(item.isOffline ? Self.offlineOpacity : 1)
        .contentShape(.rect(cornerRadius: Radius.medium))
        .onTapGesture(perform: onOpen)
        .onHover { isHovered = $0 }
        .contextMenu {
            SessionMenu(item: item)
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
        .accessibilityAddTraits(isCurrent ? .isSelected : [])
    }

    private var isCalling: Bool {
        item.session.isUnread || item.session.status == .question
    }

    private var fill: Color {
        if isCurrent {
            return .mino.sidebarAccent
        }
        return isHovered ? .mino.sidebarAccent.opacity(Self.hoverOpacity) : .clear
    }

    private static let hoverOpacity = 0.55
    private static let offlineOpacity = 0.5
}

private struct RowMenuButton: View {
    let item: InboxItem

    var body: some View {
        Menu {
            SessionMenu(item: item)
        } label: {
            Image(systemName: "ellipsis")
                .font(.system(size: Self.symbolSize))
                .frame(width: Self.side, height: Self.side)
        }
        .menuStyle(.button)
        .buttonStyle(.mino(.ghost, size: .icon, contour: .circle))
        .menuIndicator(.hidden)
        .foregroundStyle(.mino.mutedForeground)
        .fixedSize()
        .help(Text(.menuSession))
        .accessibilityLabel(Text(.menuSession))
    }

    private static let side: CGFloat = 22
    private static let symbolSize: CGFloat = 12
}

struct SessionMenu: View {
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
