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

    private static let height: CGFloat = 44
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
                .font(.system(size: Self.chevron, weight: .semibold))
                .foregroundStyle(.mino.mutedForeground)
        }
        .padding(.horizontal, Space.small)
        .frame(height: Layout.controlHeight)
    }

    private static let chevron: CGFloat = 10
}

private struct ProjectMenu: View {
    let place: ChosenPlace
    @Environment(AppModel.self) private var app

    var body: some View {
        let choices = Places.projects(app.computers, chosen: place)
        Menu {
            ForEach(choices) { choice in
                Toggle(isOn: chosen(choice.isChosen) { app.place = choice.place }) {
                    Text(verbatim: choice.name)
                    if choice.isOffline {
                        Text(.badgeOffline)
                    } else if !choice.note.isEmpty {
                        Text(verbatim: choice.note)
                    }
                }
                .disabled(choice.isOffline)
            }
            Toggle(isOn: chosen(place.project == nil) { app.place = Places.noProject(place.host) })
            {
                Text(.noProject)
            }
            Divider()
            Button(.sidebarAddProject, systemImage: "plus") {
                app.isAddingProject = true
            }
        } label: {
            PlaceLabel(
                symbol: "folder",
                label: place.project?.name ?? SessionGroups.noProject,
                isProminent: true,
            )
        }
        .menuStyle(.button)
        .buttonStyle(.mino(.ghost, size: .icon))
        .menuIndicator(.hidden)
        .fixedSize()
    }

    private func chosen(_ isOn: Bool, choose: @escaping () -> Void) -> Binding<Bool> {
        Binding(get: { isOn }, set: { _ in choose() })
    }
}

private struct HostMenu: View {
    let place: ChosenPlace
    @Environment(AppModel.self) private var app

    var body: some View {
        Menu {
            ForEach(Places.hosts(app.computers, chosen: place), id: \.0.id) { computer, next in
                Toggle(
                    isOn: Binding(
                        get: { computer.id == place.host.id },
                        set: { _ in app.place = next },
                    )
                ) {
                    Text(verbatim: computer.name)
                    if computer.isOffline {
                        Text(.badgeOffline)
                    }
                }
                .disabled(computer.isOffline)
            }
        } label: {
            PlaceLabel(
                symbol: place.host.isLocal ? "laptopcomputer" : "server.rack",
                label: place.host.name,
            )
        }
        .menuStyle(.button)
        .buttonStyle(.mino(.ghost, size: .icon))
        .menuIndicator(.hidden)
        .fixedSize()
    }
}
