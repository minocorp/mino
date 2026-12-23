import DesignSystem
import MinoCore
import SwiftUI

struct SearchView: View {
    @Environment(HomeModel.self) private var home
    @State private var query = ""
    @State private var project: String?

    var body: some View {
        let results = results
        List {
            if projects.count > 1 {
                ProjectFilter(projects: projects, project: $project)
                    .homeRow(EdgeInsets())
            }
            ForEach(results) { item in
                SearchRow(item: item)
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .scrollDismissesKeyboard(.immediately)
        .background(.mino.sidebar)
        .overlay {
            if results.isEmpty {
                ContentUnavailableView.search(text: query)
            }
        }
        .searchable(text: $query, prompt: Text(.searchPrompt))
        .navigationTitle(Text(.searchTitle))
        .navigationBarTitleDisplayMode(.inline)
    }

    private var all: [InboxItem] {
        (home.items + home.archived).sorted { $0.session.updatedAtMs > $1.session.updatedAtMs }
    }

    private var projects: [String] {
        Array(Set(all.compactMap(\.project))).sorted()
    }

    private var results: [InboxItem] {
        let words = query.trimmed
        return all.filter { item in
            (project == nil || item.project == project) && (words.isEmpty || item.matches(words))
        }
    }
}

private struct ProjectFilter: View {
    let projects: [String]
    @Binding var project: String?

    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: Space.small) {
                FilterChip(isOn: project == nil) {
                    Text(.searchAll)
                } select: {
                    project = nil
                }
                ForEach(projects, id: \.self) { name in
                    FilterChip(isOn: project == name) {
                        Text(verbatim: name)
                    } select: {
                        project = name
                    }
                }
            }
            .padding(.horizontal, Space.large)
        }
        .scrollIndicators(.hidden)
    }
}

private struct FilterChip: View {
    let isOn: Bool
    @ViewBuilder let title: Text
    let select: () -> Void

    var body: some View {
        Button(action: select) {
            title
                .font(.mino.calloutMedium)
                .foregroundStyle(isOn ? .mino.primaryForeground : .mino.foreground)
                .padding(.horizontal, Space.large)
                .frame(minHeight: TouchTarget.minimum)
                .background(isOn ? .mino.primary : .mino.stateSelected, in: .capsule)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isOn ? .isSelected : [])
        .accessibilityIdentifier(AccessibilityID.searchProject)
    }
}

private struct SearchRow: View {
    let item: InboxItem
    @Environment(NavigationModel.self) private var navigation

    var body: some View {
        Button {
            navigation.open(item.id)
        } label: {
            VStack(alignment: .leading, spacing: ReadingLine.compact) {
                HStack(alignment: .firstTextBaseline, spacing: Space.small) {
                    if let tone = item.tone {
                        StatusLabel(tone: tone)
                    }
                    Text(verbatim: item.session.title)
                        .font(.mino.bodyMedium)
                        .foregroundStyle(.mino.foreground)
                        .lineLimit(1)
                    Spacer(minLength: Space.small)
                    AgeText(date: item.updatedAt)
                        .font(.mino.footnote)
                }
                HStack(spacing: Space.small) {
                    Text(verbatim: item.place)
                        .lineLimit(1)
                    if item.session.isArchived {
                        Text(.searchArchived)
                    }
                }
                .font(.mino.footnote)
            }
            .foregroundStyle(.mino.mutedForeground)
            .padding(.vertical, Space.extraSmall)
            .contentShape(.rect)
        }
        .buttonStyle(.minoCard)
        .listRowBackground(Color.clear)
        .listRowSeparatorTint(.mino.border)
        .sessionMenu(item)
        .accessibilityIdentifier(AccessibilityID.searchResult)
    }
}

#Preview {
    NavigationStack {
        SearchView()
    }
    .environment(HomeModel(computers: [Sample.computer], items: Sample.items))
    .environment(NavigationModel())
}
