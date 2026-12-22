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
    @State private var listed: [String] = []

    var body: some View {
        MenuTrigger(id: "place-branch", placement: .belowLeading, contour: .capsule) { _ in
            PlaceLabel(symbol: "arrow.triangle.branch", label: label)
        } content: {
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
        app.menus.close()
        choose(next)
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
        VStack(alignment: .leading, spacing: 1) {
            if branches.count > Self.searchOver {
                TextField(text: $query, prompt: Text(.sidebarSearch)) {
                    Text(.branchSearch)
                }
                .textFieldStyle(.plain)
                .padding(.horizontal, Space.small + 1)
                .frame(height: Self.searchHeight)
                MenuDivider()
            }
            ScrollView {
                VStack(alignment: .leading, spacing: 1) {
                    if working > 0 {
                        Text(.branchWorking(working))
                            .font(.mino.caption)
                            .foregroundStyle(.mino.mutedForeground)
                            .padding(.horizontal, Space.small + 1)
                            .padding(.vertical, Space.extraSmall)
                    }
                    if shown.isEmpty {
                        Text(.branchNone)
                            .foregroundStyle(.mino.mutedForeground)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, Space.medium)
                    }
                    ForEach(shown, id: \.self) { branch in
                        MenuItemButton(verbatim: branch, isChecked: isChosen(branch)) {
                            choose(branch == current ? .current : .branch(name: branch))
                        }
                        .disabled(working > 0 && branch != current)
                    }
                }
            }
            .frame(maxHeight: Self.listHeight)
            .fixedSize(horizontal: false, vertical: true)
            MenuDivider()
            MenuItemButton(.branchNewWorktree, isChecked: checkout == .worktree) {
                choose(.worktree)
            }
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
    private static let searchHeight: CGFloat = 30
    private static let width: CGFloat = 236
    private static let listHeight: CGFloat = 260
}
