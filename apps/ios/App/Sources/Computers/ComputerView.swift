import DesignSystem
import MinoCore
import SwiftUI

struct ComputerView: View {
    @State private var model: ComputerModel
    @State private var isAddingProject = false
    @State private var isRemoving = false
    @Environment(HomeModel.self) private var home
    @Environment(AlertsModel.self) private var alerts
    @Environment(\.dismiss) private var dismiss

    init(id: ComputerID) {
        _model = State(initialValue: ComputerModel(id: id))
    }

    var body: some View {
        SettingsList {
            if let computer = home.computer(model.id) {
                if let settings = model.settings {
                    SleepSection(model: model, settings: settings)
                }
                ProjectsSection(
                    computer: computer,
                    add: {
                        isAddingProject = true
                    },
                    remove: { project in
                        Task {
                            await model.removeProject(project, home: home.store)
                        }
                    },
                )
                Section {
                    LabeledContent {
                        ComputerStatusText(computer: computer)
                    } label: {
                        Text(.computerStatus)
                    }
                    if !model.version.isEmpty {
                        LabeledContent {
                            Text(verbatim: model.version)
                        } label: {
                            Text(.computerVersion)
                        }
                    }
                    if !computer.isLocal {
                        Button(.computerRemove, role: .destructive) {
                            isRemoving = true
                        }
                        .accessibilityIdentifier(AccessibilityID.computerRemove)
                    }
                }
            }
        }
        .navigationTitle(Text(verbatim: home.computer(model.id)?.shownName ?? ""))
        .navigationBarTitleDisplayMode(.inline)
        .failureAlert($model.failure)
        .sheet(isPresented: $isAddingProject) {
            FolderPicker(computer: model.id)
        }
        .confirmationDialog(
            Text(.computerRemoveTitle),
            isPresented: $isRemoving,
            titleVisibility: .visible,
        ) {
            Button(.computerRemove, role: .destructive) {
                remove()
            }
            .accessibilityIdentifier(AccessibilityID.computerRemoveConfirm)
        } message: {
            Text(.computerRemoveDetail)
        }
        .task {
            await model.follow(home.store)
        }
    }

    private func remove() {
        guard let store = home.store else { return }
        Task {
            await alerts.leave(model.id, store: store)
            store.removeComputer(model.id)
        }
        dismiss()
    }
}

private struct SleepSection: View {
    let model: ComputerModel
    let settings: MachineSettings
    @Environment(HomeModel.self) private var home

    var body: some View {
        Section {
            Toggle(isOn: keepAwake) {
                Text(.computerKeepAwake)
            }
            .accessibilityIdentifier(AccessibilityID.computerKeepAwake)
            Toggle(isOn: startAtLogin) {
                Text(.computerStartAtLogin)
            }
            .accessibilityIdentifier(AccessibilityID.computerStartAtLogin)
        }
        .tint(.mino.signalFill)
    }

    private var keepAwake: Binding<Bool> {
        Binding {
            settings.keepAwake
        } set: { isOn in
            update(SettingsChange(keepAwake: isOn, startAtLogin: nil))
        }
    }

    private var startAtLogin: Binding<Bool> {
        Binding {
            settings.startAtLogin
        } set: { isOn in
            update(SettingsChange(keepAwake: nil, startAtLogin: isOn))
        }
    }

    private func update(_ change: SettingsChange) {
        Task {
            await model.update(change, home: home.store)
        }
    }
}

private struct ProjectsSection: View {
    let computer: Computer
    let add: () -> Void
    let remove: (Project) -> Void

    var body: some View {
        Section {
            ForEach(computer.projects) { project in
                VStack(alignment: .leading, spacing: ReadingLine.compact) {
                    Text(verbatim: project.name)
                    Text(verbatim: project.path)
                        .font(.mino.footnote)
                        .foregroundStyle(.mino.mutedForeground)
                        .lineLimit(1)
                        .truncationMode(.middle)
                }
                .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                    if !computer.isOffline {
                        Button(.computerRemoveProject, systemImage: "trash", role: .destructive) {
                            remove(project)
                        }
                        .accessibilityIdentifier(AccessibilityID.computerRemoveProject)
                    }
                }
            }
            if !computer.isOffline {
                Button(.computerAddProject, systemImage: "folder.badge.plus", action: add)
                    .accessibilityIdentifier(AccessibilityID.computerAddProject)
            }
        } header: {
            Text(.computerProjects)
                .font(.mino.footnoteMedium)
        }
    }
}

#Preview {
    NavigationStack {
        ComputerView(id: Sample.ref.computer)
    }
    .environment(HomeModel(computers: [Sample.computer]))
    .environment(AlertsModel())
}
