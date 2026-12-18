import DesignSystem
import MinoCore
import SwiftUI

struct NewSessionView: View {
    let onStart: (SessionRef) -> Void
    @Environment(HomeModel.self) private var home
    @Environment(\.dismiss) private var dismiss
    @State private var model = NewSessionModel()

    var body: some View {
        NavigationStack {
            Form {
                PromptSection(model: model)
                WhereSection(model: model, computers: home.computers)
                if let project = chosenProject {
                    CheckoutSection(model: model, project: project)
                }
                Section {
                    ModelMenu(
                        choice: Bindable(model.composer).choice,
                        catalogs: computer?.agents ?? [],
                    )
                } header: {
                    Text(.newSessionAgent)
                }
            }
            .navigationTitle(Text(.newSessionTitle))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                NewSessionToolbar(model: model, start: start)
            }
            .alert(isPresented: hasFailure, error: model.failure.map(FailureAlert.init)) {}
        }
        .task {
            model.prepare(home.computers)
        }
        .task(id: model.project) {
            await model.loadBranches(home.store)
        }
        .onChange(of: model.computer) { _, id in
            model.choose(id.flatMap(home.computer))
        }
    }

    private var computer: Computer? {
        model.computer.flatMap(home.computer)
    }

    private var chosenProject: Project? {
        computer?.projects.first { $0.id == model.project }
    }

    private var hasFailure: Binding<Bool> {
        Binding {
            model.failure != nil
        } set: { isShown in
            if !isShown {
                model.failure = nil
            }
        }
    }

    private func start() async {
        guard let ref = await model.start(home.store) else { return }
        dismiss()
        onStart(ref)
    }
}

private struct NewSessionToolbar: ToolbarContent {
    let model: NewSessionModel
    let start: () async -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some ToolbarContent {
        ToolbarItem(placement: .cancellationAction) {
            Button(role: .cancel) {
                dismiss()
            }
            .accessibilityIdentifier(AccessibilityID.newSessionCancel)
        }
        ToolbarItem(placement: .confirmationAction) {
            Button {
                Task {
                    await start()
                }
            } label: {
                Label(.newSessionStart, systemImage: "arrow.up")
            }
            .buttonStyle(.glassProminent)
            .disabled(!model.canStart)
            .accessibilityIdentifier(AccessibilityID.newSessionStart)
        }
    }
}

private struct PromptSection: View {
    let model: NewSessionModel
    @Environment(HomeModel.self) private var home

    var body: some View {
        Section {
            TextField(text: Bindable(model.composer).text, axis: .vertical) {
                Text(.newSessionPrompt)
            }
            .lineLimit(Self.lines)
            .accessibilityIdentifier(AccessibilityID.newSessionPrompt)
            PhotoRow(composer: model.composer) { items in
                guard let store = home.store, let computer = model.computer else { return }
                await model.composer.attach(items, store: store, computer: computer)
            }
        }
    }

    private static let lines = 4...12
}

#Preview {
    NewSessionView { _ in }
        .environment(HomeModel(computers: [Sample.computer], sections: Sample.sections))
}
