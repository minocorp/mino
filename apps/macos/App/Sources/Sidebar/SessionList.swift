import DesignSystem
import MinoCore
import SwiftUI

struct SessionList: View {
    @Environment(AppModel.self) private var app
    @State private var query = ""
    @State private var held: HeldRow?
    @State private var highlighted: SessionRef?

    var body: some View {
        let found = SessionGroups.search(app.items, for: query)
        let groups = SessionGroups.group(found, by: app.grouping, held: held)
        let order = groups.flatMap(\.items).map(\.id)
        VStack(spacing: 0) {
            SidebarToolbar(query: $query) { move($0, in: order) }
            ScrollViewReader { proxy in
                ScrollView {
                    TimelineView(.periodic(from: .now, by: Self.clock)) { context in
                        SessionRows(
                            groups: groups,
                            highlighted: query.isEmpty ? nil : highlighted ?? order.first,
                            now: context.date,
                            onOpen: open,
                        )
                    }
                    if !app.items.isEmpty, found.isEmpty {
                        Text(.sidebarNoResults)
                            .foregroundStyle(.mino.mutedForeground)
                            .padding(Space.small)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
                .scrollIndicators(.never)
                .onChange(of: highlighted) {
                    if let highlighted {
                        proxy.scrollTo(highlighted)
                    }
                }
            }
        }
        .onChange(of: query) {
            highlighted = nil
        }
    }

    private func open(_ item: InboxItem) {
        held = HeldRow(ref: item.id, group: SessionGroups.status(of: item))
        app.open(item.id)
    }

    private func move(_ move: SearchMove, in order: [SessionRef]) {
        let current = highlighted ?? order.first
        switch move {
        case .open:
            guard let current, let item = app.item(current) else { return }
            query = ""
            open(item)
        case .up, .down:
            let at = current.flatMap { order.firstIndex(of: $0) } ?? 0
            let step = move == .up ? -1 : 1
            let next = min(max(at + step, 0), order.count - 1)
            highlighted = order.indices.contains(next) ? order[next] : nil
        }
    }

    private static let clock = 15.0
}

private struct SessionRows: View {
    let groups: [ListGroup]
    let highlighted: SessionRef?
    let now: Date
    let onOpen: (InboxItem) -> Void
    @Environment(AppModel.self) private var app

    var body: some View {
        LazyVStack(alignment: .leading, spacing: 0) {
            ForEach(groups) { group in
                if !group.name.isEmpty {
                    GroupHeader(group: group)
                }
                ForEach(group.items) { item in
                    SessionRow(
                        item: item,
                        grouping: app.grouping,
                        isCurrent: app.route.session == item.id,
                        isHighlighted: highlighted == item.id,
                        now: now,
                    ) {
                        onOpen(item)
                    }
                    .padding(.bottom, 2)
                    .id(item.id)
                }
            }
        }
    }
}

private struct GroupHeader: View {
    let group: ListGroup

    var body: some View {
        HStack {
            Text(verbatim: group.name)
                .fontWeight(.medium)
            Spacer()
            if group.isOffline {
                Text(.badgeOffline)
            }
        }
        .font(.mino.caption)
        .foregroundStyle(.mino.mutedForeground)
        .padding(.horizontal, Space.small)
        .frame(height: Self.height)
        .padding(.top, Space.small)
    }

    private static let height: CGFloat = 28
}
