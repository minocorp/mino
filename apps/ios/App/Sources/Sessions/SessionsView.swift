import DesignSystem
import MinoCore
import SwiftUI

struct SessionsView: View {
    @Environment(HomeModel.self) private var home
    @Environment(NavigationModel.self) private var navigation
    @State private var query = ""
    @State private var isStarting = false

    var body: some View {
        let sections = home.sections(matching: query)
        List {
            ForEach(sections) { section in
                Section {
                    ForEach(section.items) { item in
                        NavigationLink(value: item.id) {
                            SessionRow(item: item)
                        }
                    }
                } header: {
                    SessionSectionHeader(section: section)
                }
            }
        }
        .listStyle(.plain)
        .overlay {
            if sections.isEmpty, home.isLoaded {
                SessionsEmptyView(isSearching: !query.isEmpty)
            }
        }
        .navigationTitle(Text(.sessionsTitle))
        .navigationSubtitle(Text(subtitle))
        .searchable(text: $query, prompt: Text(.sessionsSearch))
        .toolbar {
            SessionsToolbar(isStarting: $isStarting)
        }
        .sheet(isPresented: $isStarting) {
            NewSessionView { ref in
                navigation.open(ref)
            }
        }
    }

    private var subtitle: LocalizedStringResource {
        let working = home.workingCount
        return working > 0 ? .sessionsWorking(working) : .sessionsComputers(home.computers.count)
    }
}

private struct SessionsToolbar: ToolbarContent {
    @Binding var isStarting: Bool

    var body: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            NavigationLink(value: ComputersRoute()) {
                Label(.computersTitle, systemImage: "laptopcomputer")
            }
            .accessibilityIdentifier(AccessibilityID.sessionsComputers)
        }
        DefaultToolbarItem(kind: .search, placement: .bottomBar)
        ToolbarSpacer(.flexible, placement: .bottomBar)
        ToolbarItem(placement: .bottomBar) {
            Button {
                isStarting = true
            } label: {
                Label(.sessionsNew, systemImage: "plus")
            }
            .buttonStyle(.glassProminent)
            .accessibilityIdentifier(AccessibilityID.sessionsNew)
        }
    }
}

private struct SessionSectionHeader: View {
    let section: InboxSection

    var body: some View {
        HStack(spacing: Space.small) {
            Text(title)
            Text(section.items.count, format: .number)
                .foregroundStyle(.mino.mutedForeground)
        }
        .font(.mino.footnote.weight(.semibold))
    }

    private var title: LocalizedStringResource {
        switch section.attention {
        case .needsYou:
            .sessionsNeedsYou
        case .working:
            .sessionsWorkingSection
        case .idle:
            .sessionsEarlier
        }
    }
}

private struct SessionsEmptyView: View {
    let isSearching: Bool

    var body: some View {
        if isSearching {
            ContentUnavailableView.search
        } else {
            ContentUnavailableView {
                Label(.sessionsEmptyTitle, systemImage: "bubble.left.and.text.bubble.right")
            } description: {
                Text(.sessionsEmptyDescription)
            }
        }
    }
}

#Preview {
    NavigationStack {
        SessionsView()
    }
    .environment(HomeModel(computers: [Sample.computer], sections: Sample.sections))
    .environment(NavigationModel())
}
