import DesignSystem
import MinoCore
import SwiftUI

struct BranchMenu: View {
    let host: Computer
    let project: String
    let current: String
    let checkout: Checkout
    let choose: (Checkout) -> Void
    @Environment(AppModel.self) private var app
    @State private var isOpen = false
    @State private var listed: [String] = []

    var body: some View {
        Button {
            isOpen.toggle()
        } label: {
            PlaceLabel(symbol: "arrow.triangle.branch", label: label)
        }
        .buttonStyle(.mino(.ghost, size: .icon))
        .fixedSize()
        .popover(isPresented: $isOpen, arrowEdge: .bottom) {
            BranchList(
                branches: branches,
                current: current,
                checkout: checkout,
                working: working,
                choose: pick,
            )
        }
        .task {
            guard let store = app.store else { return }
            do throws(CoreError) {
                listed = try await store.branches(of: project, on: host.computerID)
            } catch {
                listed = []
            }
        }
    }

    private func pick(_ next: Checkout) {
        choose(next)
        isOpen = false
    }

    private var label: String {
        switch checkout {
        case .worktree:
            String(localized: .branchNewWorktree)
        case .branch(let name):
            name
        case .current:
            current
        }
    }

    private var branches: [String] {
        listed.contains(current) ? listed : [current] + listed
    }

    private var working: Int {
        app.items.count { item in
            item.host == host.id && item.session.project == project
                && item.session.worktreeBranch == nil
                && (item.session.status == .working || item.session.status == .question)
        }
    }
}

private struct BranchList: View {
    let branches: [String]
    let current: String
    let checkout: Checkout
    let working: Int
    let choose: (Checkout) -> Void
    @State private var query = ""

    var body: some View {
        let shown =
            query.isEmpty
            ? branches : branches.filter { $0.localizedCaseInsensitiveContains(query) }
        VStack(alignment: .leading, spacing: 0) {
            if branches.count > Self.searchOver {
                TextField(text: $query, prompt: Text(.sidebarSearch)) {
                    Text(.branchSearch)
                }
                .textFieldStyle(.plain)
                .padding(.horizontal, Space.medium)
                .frame(height: Layout.controlHeight + Space.extraSmall)
                Divider()
            }
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    if working > 0 {
                        Text(.branchWorking(working))
                            .font(.mino.caption)
                            .foregroundStyle(.mino.mutedForeground)
                            .padding(.horizontal, Space.small)
                            .padding(.top, Space.small + 2)
                            .padding(.bottom, Space.extraSmall)
                    }
                    if shown.isEmpty {
                        Text(.branchNone)
                            .foregroundStyle(.mino.mutedForeground)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, Space.large)
                    }
                    ForEach(shown, id: \.self) { branch in
                        BranchRow(name: branch, isChosen: isChosen(branch)) {
                            choose(branch == current ? .current : .branch(name: branch))
                        }
                        .disabled(working > 0 && branch != current)
                    }
                }
                .padding(Space.extraSmall)
            }
            .frame(maxHeight: Self.listHeight)
            .fixedSize(horizontal: false, vertical: true)
            Divider()
            BranchRow(name: String(localized: .branchNewWorktree), isChosen: checkout == .worktree)
            {
                choose(.worktree)
            }
            .padding(Space.extraSmall)
        }
        .frame(width: Self.width)
    }

    private func isChosen(_ branch: String) -> Bool {
        switch checkout {
        case .worktree:
            false
        case .branch(let name):
            name == branch
        case .current:
            branch == current
        }
    }

    private static let searchOver = 7
    private static let width: CGFloat = 240
    private static let listHeight: CGFloat = 300
}

private struct BranchRow: View {
    let name: String
    let isChosen: Bool
    let choose: () -> Void
    @Environment(\.isEnabled) private var isEnabled

    var body: some View {
        ListButton(action: choose) {
            Text(verbatim: name)
                .lineLimit(1)
            Spacer(minLength: Space.small)
            if isChosen {
                Image(systemName: "checkmark")
            }
        }
        .opacity(isEnabled ? 1 : Self.disabledOpacity)
    }

    private static let disabledOpacity = 0.5
}
