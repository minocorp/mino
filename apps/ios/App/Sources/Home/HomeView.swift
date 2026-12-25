import DesignSystem
import MinoCore
import SwiftUI

struct HomeView: View {
    let space: Namespace.ID
    @Environment(HomeModel.self) private var home

    var body: some View {
        let board = home.board
        List {
            ForEach(home.offlineComputers) { computer in
                OfflineRow(computer: computer)
            }
            ForEach(board.cards) { item in
                SessionButton(item: item, space: space, shape: .card)
            }
            HomeSection(title: .homeFurtherResults, items: board.furtherResults, space: space)
            HomeSection(title: .homeWorking, items: board.working, space: space)
            HomeSection(title: .homeEarlier, items: board.earlier, space: space)
        }
        .listStyle(.plain)
        .listSectionSpacing(0)
        .environment(\.defaultMinListRowHeight, 0)
        .scrollContentBackground(.hidden)
        .scrollDismissesKeyboard(.interactively)
        .background(.mino.sidebar)
        .refreshable {
            await home.checkPullRequests()
        }
        .animation(.snappy, value: board)
        .overlay {
            if !home.isLoaded {
                ProgressView()
            } else if home.items.isEmpty {
                FirstTaskView(computer: home.computers.first)
            }
        }
        .scrollEdgeEffectStyle(.soft, for: .all)
        .safeAreaBar(edge: .bottom) {
            StartDock()
        }
        .toolbar {
            HomeToolbar()
        }
        .navigationBarTitleDisplayMode(.inline)
    }
}

private struct HomeSection: View {
    let title: LocalizedStringResource
    let items: [InboxItem]
    let space: Namespace.ID

    var body: some View {
        if !items.isEmpty {
            Text(title)
                .font(.mino.footnoteMedium)
                .foregroundStyle(.mino.mutedForeground)
                .accessibilityAddTraits(.isHeader)
                .homeRow(
                    EdgeInsets(
                        top: Space.large,
                        leading: SessionLine.inset,
                        bottom: Space.extraSmall,
                        trailing: Space.large,
                    )
                )
            ForEach(items) { item in
                SessionButton(item: item, space: space, shape: .line)
            }
        }
    }
}

private struct HomeToolbar: ToolbarContent {
    var body: some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            Image(.minoLogo)
                .resizable()
                .scaledToFit()
                .frame(width: Self.logoWidth)
                .foregroundStyle(.mino.foreground)
                .accessibilityLabel(Text(verbatim: "Mino"))
        }
        .sharedBackgroundVisibility(.hidden)
        ToolbarItemGroup(placement: .topBarTrailing) {
            NavigationLink(value: Route.search) {
                Label(.homeSearch, systemImage: "magnifyingglass")
            }
            .accessibilityIdentifier(AccessibilityID.homeSearch)
            NavigationLink(value: Route.computers) {
                Label(.computersTitle, systemImage: "laptopcomputer")
            }
            .accessibilityIdentifier(AccessibilityID.homeComputers)
        }
    }

    private static let logoWidth: CGFloat = 44
}

private struct OfflineRow: View {
    let computer: Computer

    var body: some View {
        NavigationLink(value: Route.computers) {
            HStack(alignment: .firstTextBaseline, spacing: Space.small) {
                Image(systemName: "wifi.slash")
                    .accessibilityHidden(true)
                Text(.homeOffline(computer.shownName, Age.sentence(since: computer.seenAt)))
            }
            .font(.mino.footnote)
            .foregroundStyle(.mino.mutedForeground)
        }
        .navigationLinkIndicatorVisibility(.hidden)
        .homeRow(
            EdgeInsets(
                top: 0,
                leading: SessionLine.inset,
                bottom: Space.medium,
                trailing: SessionLine.inset,
            )
        )
        .accessibilityIdentifier(AccessibilityID.homeOffline)
    }
}

private struct FirstTaskView: View {
    let computer: Computer?

    var body: some View {
        VStack(spacing: Space.small) {
            Text(.homeFirstTitle)
                .font(.mino.title)
            Text(.homeFirstBody(computer?.shownName ?? ""))
                .font(.mino.callout)
                .foregroundStyle(.mino.mutedForeground)
        }
        .multilineTextAlignment(.center)
        .padding(Space.extraLarge)
    }
}

extension View {
    func homeRow(_ insets: EdgeInsets) -> some View {
        listRowInsets(insets)
            .listRowBackground(Color.clear)
            .listRowSeparator(.hidden)
    }
}

#Preview {
    @Previewable @Namespace var space
    NavigationStack {
        HomeView(space: space)
    }
    .environment(HomeModel(computers: [Sample.computer], items: Sample.items))
    .environment(NavigationModel())
    .environment(ComposersModel())
}
