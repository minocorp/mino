import DesignSystem
import MinoCore
import SwiftUI

struct PlaceBar: View {
    let place: ChosenPlace
    let checkout: Checkout
    let chooseCheckout: (Checkout) -> Void
    @Environment(AppModel.self) private var app

    var body: some View {
        HStack(alignment: .bottom, spacing: Space.extraSmall) {
            if !place.host.isOffline {
                ProjectMenu(place: place)
                if app.computers.count > 1 {
                    HostMenu(place: place)
                }
                if let project = place.project, let branch = project.branch {
                    BranchMenu(
                        host: place.host,
                        project: project.id,
                        current: branch,
                        checkout: checkout,
                        choose: chooseCheckout,
                    )
                    .id(project.id)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, Space.extraSmall + 2)
        .frame(height: Self.height, alignment: .bottom)
    }

    private static let height: CGFloat = 42
}

struct PlaceLabel: View {
    let symbol: String
    let label: String
    var isProminent = false

    var body: some View {
        HStack(spacing: Space.small) {
            Image(systemName: symbol)
                .foregroundStyle(.mino.mutedForeground)
            Text(verbatim: label)
                .fontWeight(.regular)
                .foregroundStyle(isProminent ? Color.mino.foreground : .mino.mutedForeground)
                .lineLimit(1)
            Image(systemName: "chevron.down")
                .font(.system(size: Self.chevron, weight: .medium))
                .foregroundStyle(.mino.mutedForeground)
        }
        .padding(.horizontal, Space.small + 2)
        .frame(height: Self.height)
    }

    private static let height: CGFloat = 30
    private static let chevron: CGFloat = 9.5
}

private struct ProjectMenu: View {
    let place: ChosenPlace
    @Environment(AppModel.self) private var app

    var body: some View {
        let choices = Places.projects(app.computers, chosen: place)
        MenuTrigger(id: "place-project", placement: .belowLeading, contour: .capsule) { _ in
            PlaceLabel(
                symbol: "folder",
                label: place.project?.name ?? SessionGroups.noProject,
                isProminent: true,
            )
        } content: {
            VStack(alignment: .leading, spacing: 1) {
                ScrollView {
                    VStack(alignment: .leading, spacing: 1) {
                        ForEach(choices) { choice in
                            MenuItemButton(
                                verbatim: choice.name,
                                note: choice.isOffline
                                    ? String(localized: .badgeOffline) : choice.note,
                                isChecked: choice.isChosen,
                            ) {
                                app.place = choice.place
                            }
                            .disabled(choice.isOffline)
                        }
                        MenuItemButton(.noProject, isChecked: place.project == nil) {
                            app.place = Places.noProject(place.host)
                        }
                    }
                }
                .frame(maxHeight: Self.listHeight)
                .fixedSize(horizontal: false, vertical: true)
                MenuDivider()
                MenuItemButton(title: String(localized: .sidebarAddProject)) {
                    app.openAddProject()
                } icon: {
                    Image(systemName: "plus")
                        .font(.system(size: Self.plusSize))
                        .foregroundStyle(.mino.mutedForeground)
                }
            }
            .frame(width: Self.width)
        }
    }

    private static let width: CGFloat = 228
    private static let listHeight: CGFloat = 260
    private static let plusSize: CGFloat = 12
}

private struct HostMenu: View {
    let place: ChosenPlace
    @Environment(AppModel.self) private var app

    var body: some View {
        MenuTrigger(id: "place-host", placement: .belowLeading, contour: .capsule) { _ in
            PlaceLabel(
                symbol: place.host.isLocal ? "laptopcomputer" : "server.rack",
                label: place.host.name,
            )
        } content: {
            VStack(alignment: .leading, spacing: 1) {
                ForEach(Places.hosts(app.computers, chosen: place), id: \.0.id) { computer, next in
                    MenuItemButton(
                        verbatim: computer.name,
                        note: computer.isOffline ? String(localized: .badgeOffline) : nil,
                        isChecked: computer.id == place.host.id,
                    ) {
                        app.place = next
                    }
                    .disabled(computer.isOffline)
                }
            }
            .frame(width: Self.width)
        }
    }

    private static let width: CGFloat = 200
}
