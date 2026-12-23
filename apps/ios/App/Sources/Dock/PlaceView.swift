import DesignSystem
import MinoCore
import SwiftUI

struct PlaceView: View {
    let model: StartModel
    @Environment(HomeModel.self) private var home
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            SettingsList {
                ForEach(home.computers) { computer in
                    if computer.isOffline {
                        OfflineSection(computer: computer)
                    } else {
                        ProjectSection(model: model, computer: computer)
                        if computer.computerID == model.computer,
                            let project = project(on: computer)
                        {
                            CheckoutSection(model: model, project: project)
                        }
                    }
                }
            }
            .navigationTitle(Text(.placeTitle))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button(role: .confirm) {
                        dismiss()
                    }
                    .accessibilityIdentifier(AccessibilityID.placeDone)
                }
            }
        }
        .presentationBackground(.mino.sidebar)
        .task(id: model.project) {
            await model.loadBranches(home.store)
        }
    }

    private func project(on computer: Computer) -> Project? {
        computer.projects.first { $0.id == model.project }
    }
}

private struct ProjectSection: View {
    let model: StartModel
    let computer: Computer
    @Environment(HomeModel.self) private var home

    var body: some View {
        Section {
            ForEach(computer.projects) { project in
                CheckRow(title: Text(verbatim: project.name), isOn: isChosen(project.id)) {
                    model.choose(project.id, on: computer, store: home.store)
                }
            }
            CheckRow(title: Text(.placeNoProject), isOn: isChosen(nil)) {
                model.choose(nil, on: computer, store: home.store)
            }
        } header: {
            Text(verbatim: computer.shownName)
                .font(.mino.footnoteMedium)
        }
    }

    private func isChosen(_ project: String?) -> Bool {
        model.computer == computer.computerID && model.project == project
    }
}

private struct CheckoutSection: View {
    let model: StartModel
    let project: Project

    var body: some View {
        Section {
            CheckRow(
                title: Text(.placeCurrent),
                detail: Text(.placeCurrentDetail),
                isOn: model.checkout != .worktree,
            ) {
                guard model.checkout == .worktree else { return }
                model.checkout = .current
            }
            if model.checkout != .worktree, model.branches.count > 1 {
                Picker(selection: branch) {
                    ForEach(model.branches, id: \.self) { branch in
                        Text(verbatim: branch)
                    }
                } label: {
                    Text(.placeBranch)
                        .font(.mino.body)
                }
                .pickerStyle(.navigationLink)
                .accessibilityIdentifier(AccessibilityID.placeBranch)
            }
            CheckRow(
                title: Text(.placeWorktree),
                detail: Text(.placeWorktreeDetail),
                isOn: model.checkout == .worktree,
            ) {
                model.checkout = .worktree
            }
        } header: {
            Text(.placeFolder(project.name))
                .font(.mino.footnoteMedium)
        }
    }

    private var branch: Binding<String> {
        Binding {
            guard case .branch(let name) = model.checkout else { return project.branch ?? "" }
            return name
        } set: { name in
            model.checkout = name == project.branch ? .current : .branch(name)
        }
    }
}

private struct OfflineSection: View {
    let computer: Computer

    var body: some View {
        Section {
            HStack {
                Text(verbatim: computer.shownName)
                Spacer()
                Text(.placeOffline)
            }
            .font(.mino.body)
            .foregroundStyle(.mino.mutedForeground)
        }
    }
}

private struct CheckRow: View {
    let title: Text
    var detail: Text?
    let isOn: Bool
    let select: () -> Void

    var body: some View {
        Button(action: select) {
            HStack {
                VStack(alignment: .leading, spacing: ReadingLine.compact) {
                    title
                        .font(.mino.body)
                    detail
                        .font(.mino.footnote)
                        .foregroundStyle(.mino.mutedForeground)
                }
                Spacer()
                if isOn {
                    Image(systemName: "checkmark")
                        .fontWeight(.semibold)
                }
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isOn ? .isSelected : [])
        .accessibilityIdentifier(AccessibilityID.placeChoice)
    }
}

#Preview {
    PlaceView(model: StartModel())
        .environment(HomeModel(computers: [Sample.computer]))
}
