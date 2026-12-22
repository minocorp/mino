import DesignSystem
import MinoCore
import SwiftUI

struct SearchModal: View {
    @Environment(AppModel.self) private var app
    @State private var query = ""
    @State private var highlighted: SessionRef?
    @FocusState private var isFocused: Bool

    var body: some View {
        let found = SessionGroups.search(app.items, for: query)
        let active = highlighted ?? found.first?.id
        ZStack(alignment: .top) {
            Color.black.opacity(Self.scrimOpacity)
                .ignoresSafeArea()
                .onTapGesture { app.isSearching = false }
            VStack(spacing: 0) {
                SearchModalField(
                    query: $query,
                    isFocused: $isFocused,
                    onMove: { move($0, in: found, current: active) },
                    onDismiss: { app.isSearching = false },
                )
                Rectangle()
                    .fill(.mino.border)
                    .frame(height: 1)
                SearchModalList(items: found, active: active, onPick: pick)
            }
            .frame(width: Self.width)
            .background(.mino.popover, in: .rect(cornerRadius: Layout.insetCorner))
            .overlay {
                RoundedRectangle(cornerRadius: Layout.insetCorner)
                    .strokeBorder(.mino.border)
            }
            .shadow(
                color: .black.opacity(Self.shadowOpacity),
                radius: Self.shadowRadius,
                y: Self.shadowDrop,
            )
            .padding(.top, Self.topOffset)
        }
        .onAppear { isFocused = true }
        .onChange(of: query) { highlighted = nil }
    }

    private func pick(_ item: InboxItem) {
        app.isSearching = false
        app.open(item.id)
    }

    private func move(_ step: SearchStep, in items: [InboxItem], current: SessionRef?) {
        switch step {
        case .open:
            if let current, let item = items.first(where: { $0.id == current }) {
                pick(item)
            }
        case .up, .down:
            guard !items.isEmpty else { return }
            let index = current.flatMap { id in items.firstIndex { $0.id == id } } ?? 0
            let delta = step == .up ? -1 : 1
            let next = (index + delta + items.count) % items.count
            highlighted = items[next].id
        }
    }

    private static let width: CGFloat = 480
    private static let topOffset: CGFloat = 88
    private static let scrimOpacity = 0.38
    private static let shadowOpacity = 0.28
    private static let shadowRadius: CGFloat = 24
    private static let shadowDrop: CGFloat = 10
}

private enum SearchStep {
    case up
    case down
    case open
}

private struct SearchModalField: View {
    @Binding var query: String
    var isFocused: FocusState<Bool>.Binding
    let onMove: (SearchStep) -> Void
    let onDismiss: () -> Void

    var body: some View {
        HStack(spacing: Space.small) {
            Image(systemName: "magnifyingglass")
                .font(.system(size: Self.symbolSize))
                .foregroundStyle(.mino.mutedForeground)
            TextField(text: $query, prompt: Text(.sidebarSearch)) {
                Text(.sidebarSearch)
            }
            .textFieldStyle(.plain)
            .focused(isFocused)
            .onKeyPress(.upArrow) {
                onMove(.up)
                return .handled
            }
            .onKeyPress(.downArrow) {
                onMove(.down)
                return .handled
            }
            .onKeyPress(.return) {
                onMove(.open)
                return .handled
            }
            .onExitCommand(perform: onDismiss)
            if !query.isEmpty {
                IconButton(symbol: "xmark", label: .sidebarClearSearch, side: Self.clearSide) {
                    query = ""
                }
            } else {
                Kbd(keys: Self.escapeKey)
            }
        }
        .padding(.horizontal, Space.medium)
        .frame(height: Self.height)
    }

    private static let height: CGFloat = 42
    private static let symbolSize: CGFloat = 14
    private static let clearSide: CGFloat = 20
    private static let escapeKey = "ESC"
}

private struct SearchModalList: View {
    let items: [InboxItem]
    let active: SessionRef?
    let onPick: (InboxItem) -> Void

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 2) {
                    if items.isEmpty {
                        Text(.sidebarNoResults)
                            .foregroundStyle(.mino.mutedForeground)
                            .padding(.horizontal, Space.small)
                            .padding(.vertical, Space.medium)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    } else {
                        ForEach(items) { item in
                            SearchResultRow(item: item, isActive: active == item.id) {
                                onPick(item)
                            }
                            .id(item.id)
                        }
                    }
                }
                .padding(Space.small)
            }
            .frame(maxHeight: Self.maxHeight)
            .fixedSize(horizontal: false, vertical: true)
            .onChange(of: active) {
                if let active {
                    proxy.scrollTo(active)
                }
            }
        }
    }

    private static let maxHeight: CGFloat = 300
}

private struct SearchResultRow: View {
    let item: InboxItem
    let isActive: Bool
    let onPick: () -> Void
    @State private var isHovered = false

    var body: some View {
        HStack(spacing: Space.small) {
            Text(verbatim: item.session.title)
                .lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
            if let project = item.project {
                Text(verbatim: project)
                    .font(.mino.caption)
                    .foregroundStyle(.mino.mutedForeground)
                    .lineLimit(1)
            }
            Text(Age.resource(since: Date(milliseconds: item.session.updatedAtMs), now: .now))
                .font(.mino.caption)
                .foregroundStyle(.mino.mutedForeground)
                .monospacedDigit()
                .fixedSize()
            SessionDot(item: item)
        }
        .padding(.horizontal, Space.small)
        .frame(height: Self.height)
        .background(fill, in: .rect(cornerRadius: Radius.medium))
        .opacity(item.isOffline ? Self.offlineOpacity : 1)
        .contentShape(.rect)
        .onTapGesture(perform: onPick)
        .onHover { isHovered = $0 }
    }

    private var fill: Color {
        if isActive {
            return .mino.accent
        }
        return isHovered ? .mino.accent.opacity(Self.hoverOpacity) : .clear
    }

    private static let height: CGFloat = 32
    private static let hoverOpacity = 0.55
    private static let offlineOpacity = 0.5
}
