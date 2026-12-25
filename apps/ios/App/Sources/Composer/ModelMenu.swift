import DesignSystem
import MinoCore
import SwiftUI

struct ModelMenu: View {
    @Binding var choice: ModelChoice?
    let catalogs: [AgentCatalog]
    var context: ContextUsage?
    var limits: [UsageLimit] = []

    var body: some View {
        Menu {
            ForEach(visibleCatalogs) { catalog in
                Section {
                    if catalog.models.isEmpty, let error = catalog.error {
                        Button {
                        } label: {
                            Text(verbatim: error)
                        }
                        .disabled(true)
                    } else {
                        ForEach(catalog.models) { model in
                            Toggle(isOn: chosen(model, of: catalog.agent)) {
                                Text(verbatim: model.name)
                            }
                        }
                    }
                } header: {
                    Text(verbatim: catalog.name)
                }
            }
            if let model = current, model.efforts.count > 1 {
                Picker(selection: effort) {
                    ForEach(model.efforts, id: \.self) { effort in
                        Text(verbatim: EffortText.name(effort))
                            .tag(Optional(effort))
                    }
                } label: {
                    Text(.composerEffort)
                }
                .pickerStyle(.menu)
            }
            UsageSection(context: context, limits: limits)
        } label: {
            ModelChip(choice: choice, model: current)
        }
        .accessibilityIdentifier(AccessibilityID.composerModel)
    }

    private var visibleCatalogs: [AgentCatalog] {
        catalogs.filter { catalog in
            !catalog.models.isEmpty || !(catalog.error?.trimmed.isEmpty ?? true)
        }
    }

    private var current: Model? {
        ModelChoices.model(for: choice, in: catalogs)
    }

    private var effort: Binding<String?> {
        Binding {
            choice?.effort
        } set: { effort in
            guard let choice else { return }
            self.choice = ModelChoice(agent: choice.agent, model: choice.model, effort: effort)
        }
    }

    private func chosen(_ model: Model, of agent: Agent) -> Binding<Bool> {
        Binding {
            choice?.agent == agent && choice?.model == model.id
        } set: { isOn in
            guard isOn else { return }
            choice = ModelChoices.choose(model, agent: agent, effort: choice?.effort)
        }
    }
}

private struct ModelChip: View {
    let choice: ModelChoice?
    let model: Model?
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        ToolChip(title: title, note: note) {
            if let choice, !typeSize.isAccessibilitySize {
                AgentMark(agent: choice.agent)
                    .frame(width: Space.large, height: Space.large)
            }
        }
    }

    private var title: Text {
        guard let choice else { return Text(.composerNoModel) }
        return Text(verbatim: model?.name ?? choice.model)
    }

    private var note: Text? {
        guard let effort = choice?.effort, !typeSize.isAccessibilitySize else { return nil }
        return Text(verbatim: EffortText.name(effort))
    }
}

#Preview {
    @Previewable @State var choice: ModelChoice? = Sample.choice
    ModelMenu(
        choice: $choice,
        catalogs: Sample.catalogs,
        context: Sample.context,
        limits: Sample.limits,
    )
}
