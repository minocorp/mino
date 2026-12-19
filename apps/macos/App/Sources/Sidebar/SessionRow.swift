import DesignSystem
import MinoCore
import SwiftUI

struct SessionRow: View {
    let item: InboxItem
    let grouping: Grouping
    let isCurrent: Bool
    let isHighlighted: Bool
    let now: Date
    let onOpen: () -> Void
    @Environment(AppModel.self) private var app
    @State private var isHovered = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: Space.small) {
                if app.renaming == item.id {
                    TitleField(title: item.session.title) { title in
                        app.rename(item.id, to: title)
                    }
                } else {
                    Text(verbatim: item.session.title)
                        .fontWeight(isCalling ? .medium : .regular)
                        .lineLimit(1)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                SessionBadge(item: item, grouping: grouping, now: now)
            }
            .frame(height: TypeScale.bodyLine)
            RowPlace(item: item, grouping: grouping, isLocal: isLocal)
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

    private var isLocal: Bool {
        app.computer(item.id.computer)?.isLocal ?? false
    }

    private var fill: Color {
        if isCurrent {
            return .mino.sidebarAccent
        }
        return isHovered || isHighlighted ? .mino.sidebarAccent.opacity(Self.hoverOpacity) : .clear
    }

    private static let hoverOpacity = 0.6
    private static let offlineOpacity = 0.75
}

private struct RowPlace: View {
    let item: InboxItem
    let grouping: Grouping
    let isLocal: Bool

    var body: some View {
        HStack(spacing: Space.extraSmall + 2) {
            AgentMark(agent: item.session.choice.agent)
                .frame(width: Self.iconSide, height: Self.iconSide)
            if grouping != .project {
                Text(verbatim: item.project ?? SessionGroups.noProject)
                    .lineLimit(1)
            }
            if showsHost {
                HStack(spacing: Space.extraSmall) {
                    Image(systemName: isLocal ? "laptopcomputer" : "server.rack")
                        .font(.system(size: Self.iconSide - 1))
                    Text(verbatim: item.hostName)
                        .lineLimit(1)
                }
            }
        }
        .font(.mino.caption)
        .foregroundStyle(.mino.mutedForeground)
        .frame(height: TypeScale.captionLine)
    }

    private var showsHost: Bool {
        grouping == .project || (grouping != .host && !isLocal)
    }

    private static let iconSide: CGFloat = 12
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

private struct TitleField: View {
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
