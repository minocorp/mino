import DesignSystem
import SwiftUI

enum SearchMove {
    case up
    case down
    case open
}

struct SidebarToolbar: View {
    @Binding var query: String
    let onMove: (SearchMove) -> Void
    @Environment(AppModel.self) private var app

    var body: some View {
        HStack(spacing: 2) {
            SearchField(query: $query, onMove: onMove)
                .padding(.trailing, Space.extraSmall)
            GroupingMenu()
            IconButton(symbol: "folder.badge.plus", label: .sidebarAddProject) {
                app.isAddingProject = true
            }
            IconButton(
                symbol: "square.and.pencil",
                label: .sidebarNewSession,
                isProminent: true,
                isActive: app.route.isNewSession,
            ) {
                app.show(.newSession)
            }
        }
        .padding(.top, Space.extraSmall)
        .padding(.bottom, Space.small)
    }
}

private struct SearchField: View {
    @Binding var query: String
    let onMove: (SearchMove) -> Void
    @Environment(AppModel.self) private var app
    @FocusState private var isFocused: Bool

    var body: some View {
        HStack(spacing: Space.small) {
            Image(systemName: "magnifyingglass")
                .font(.system(size: Self.symbolSize))
                .foregroundStyle(.mino.mutedForeground)
            TextField(text: $query, prompt: Text(.sidebarSearch)) {
                Text(.sidebarSearch)
            }
            .textFieldStyle(.plain)
            .focused($isFocused)
            .onKeyPress(.upArrow) { move(.up) }
            .onKeyPress(.downArrow) { move(.down) }
            .onKeyPress(.return) { move(.open) }
            .onExitCommand { query = "" }
            if query.isEmpty {
                Kbd(keys: Self.shortcut)
            } else {
                Button {
                    query = ""
                } label: {
                    Image(systemName: "xmark")
                        .font(.system(size: Self.clearSize, weight: .semibold))
                        .frame(width: Self.clearSide, height: Self.clearSide)
                }
                .buttonStyle(.mino(.ghost, size: .icon))
                .accessibilityLabel(Text(.sidebarClearSearch))
            }
        }
        .padding(.leading, Space.medium - 2)
        .padding(.trailing, Space.extraSmall + 2)
        .frame(height: Layout.controlHeight)
        .background(.mino.input.opacity(Self.fillOpacity), in: .rect(cornerRadius: Radius.medium))
        .overlay {
            RoundedRectangle(cornerRadius: Radius.medium)
                .strokeBorder(isFocused ? Color.mino.ring : Color.mino.input)
        }
        .onChange(of: app.searchRequest) {
            isFocused = true
        }
    }

    private func move(_ move: SearchMove) -> KeyPress.Result {
        guard !query.isEmpty else { return .ignored }
        onMove(move)
        return .handled
    }

    private static let shortcut = "⌘K"
    private static let symbolSize: CGFloat = 14
    private static let clearSize: CGFloat = 9
    private static let clearSide: CGFloat = 20
    private static let fillOpacity = 0.3
}

private struct GroupingMenu: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        @Bindable var app = app
        Menu {
            Picker(selection: $app.grouping) {
                ForEach(Grouping.allCases) { grouping in
                    Text(grouping.label)
                        .tag(grouping)
                }
            } label: {
                Text(.groupingTitle)
            }
            .pickerStyle(.inline)
        } label: {
            Image(systemName: "line.3.horizontal.decrease")
                .font(.system(size: Self.symbolSize))
                .frame(width: Layout.iconButton, height: Layout.iconButton)
        }
        .menuStyle(.button)
        .buttonStyle(.mino(.ghost, size: .icon))
        .menuIndicator(.hidden)
        .foregroundStyle(.mino.mutedForeground)
        .fixedSize()
        .help(Text(.sidebarListOptions))
        .accessibilityLabel(Text(.sidebarListOptions))
    }

    private static let symbolSize: CGFloat = 14
}
