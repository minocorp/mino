import DesignSystem
import MinoCore
import SwiftUI

struct SessionList: View {
    @Environment(AppModel.self) private var app
    @State private var held: HeldRow?
    @State private var collapsed: Set<String> = []

    var body: some View {
        let groups = SessionGroups.group(
            app.items,
            by: app.grouping,
            sort: app.sorting,
            held: held,
        )
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                if groups.isEmpty {
                    GroupHeader(
                        title: String(localized: .sidebarSessions),
                        isCollapsible: false,
                        isCollapsed: false,
                        showsActions: true,
                    ) {}
                } else {
                    ForEach(Array(groups.enumerated()), id: \.element.id) { index, group in
                        let title =
                            group.name.isEmpty ? String(localized: .sidebarSessions) : group.name
                        let isCollapsible = !group.name.isEmpty
                        let isCollapsed = isCollapsible && collapsed.contains(group.id)
                        GroupHeader(
                            title: title,
                            isCollapsible: isCollapsible,
                            isCollapsed: isCollapsed,
                            showsActions: index == 0,
                        ) {
                            toggle(group.id)
                        }
                        if !isCollapsed {
                            ForEach(group.items) { item in
                                SessionRow(
                                    item: item,
                                    isCurrent: app.route.session == item.id,
                                ) {
                                    open(item)
                                }
                                .padding(.bottom, 1)
                                .id(item.id)
                            }
                        }
                    }
                }
            }
        }
        .scrollIndicators(.never)
    }

    private func open(_ item: InboxItem) {
        held = HeldRow(ref: item.id, group: SessionGroups.status(of: item))
        app.open(item.id)
    }

    private func toggle(_ id: String) {
        withAnimation(.snappy(duration: Self.collapseAnimation)) {
            collapsed.formSymmetricDifference([id])
        }
    }

    private static let collapseAnimation = 0.16
}

private struct GroupHeader: View {
    let title: String
    let isCollapsible: Bool
    let isCollapsed: Bool
    let showsActions: Bool
    let onToggle: () -> Void
    @Environment(AppModel.self) private var app
    @State private var isHovered = false

    var body: some View {
        HStack(spacing: Space.extraSmall) {
            Button {
                if isCollapsible {
                    onToggle()
                }
            } label: {
                HStack(spacing: Space.extraSmall) {
                    Text(verbatim: title)
                        .font(.mino.caption.weight(.medium))
                        .lineLimit(1)
                    if isCollapsible {
                        Image(systemName: isCollapsed ? "chevron.right" : "chevron.down")
                            .font(.system(size: Self.chevronSize, weight: .semibold))
                            .opacity(isHovered || isCollapsed ? 1 : 0)
                    }
                }
                .foregroundStyle(.mino.mutedForeground)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            Spacer(minLength: Space.extraSmall)
            if showsActions {
                HStack(spacing: 2) {
                    IconButton(
                        symbol: "folder.badge.plus",
                        label: .sidebarAddProject,
                        side: Self.actionSide,
                    ) {
                        app.isAddingProject = true
                    }
                    CustomizeMenu(side: Self.actionSide)
                }
                .opacity(isHovered ? 1 : 0)
            }
        }
        .padding(.horizontal, Space.small)
        .frame(height: Self.height)
        .padding(.top, Space.small)
        .contentShape(.rect)
        .onHover { isHovered = $0 }
    }

    private static let height: CGFloat = 24
    private static let chevronSize: CGFloat = 9
    private static let actionSide: CGFloat = 22
}

private struct CustomizeMenu: View {
    let side: CGFloat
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
            Divider()
            Picker(selection: $app.sorting) {
                ForEach(SessionSort.allCases) { sorting in
                    Text(sorting.label)
                        .tag(sorting)
                }
            } label: {
                Text(.sortingTitle)
            }
            .pickerStyle(.inline)
            .disabled(app.grouping == .status)
        } label: {
            Image(systemName: "slider.horizontal.3")
                .font(.system(size: Self.symbolSize))
                .frame(width: side, height: side)
        }
        .menuStyle(.button)
        .buttonStyle(.mino(.ghost, size: .icon, contour: .circle))
        .menuIndicator(.hidden)
        .foregroundStyle(.mino.mutedForeground)
        .fixedSize()
        .help(Text(.sidebarCustomize))
        .accessibilityLabel(Text(.sidebarCustomize))
    }

    private static let symbolSize: CGFloat = 11
}
