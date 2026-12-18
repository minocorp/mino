import DesignSystem
import MinoCore
import SwiftUI

struct ModelMenu: View {
    @Binding var choice: ModelChoice?
    let catalogs: [AgentCatalog]

    var body: some View {
        Menu {
            ForEach(catalogs) { catalog in
                Section {
                    ForEach(catalog.models) { model in
                        Toggle(isOn: chosen(model, of: catalog.agent)) {
                            Text(verbatim: model.name)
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
        } label: {
            ModelChip(choice: choice, model: current)
        }
        .accessibilityIdentifier(AccessibilityID.composerModel)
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

struct ModelChip: View {
    let choice: ModelChoice?
    let model: Model?

    var body: some View {
        HStack(spacing: Space.extraSmall) {
            if let choice {
                AgentMark(agent: choice.agent)
                    .frame(width: Space.large, height: Space.large)
                Text(verbatim: model?.name ?? choice.model)
                if let effort = choice.effort {
                    Text(verbatim: EffortText.name(effort))
                        .foregroundStyle(.mino.mutedForeground)
                }
            } else {
                Text(.composerNoModel)
            }
            Image(systemName: "chevron.up.chevron.down")
                .font(.mino.caption)
                .foregroundStyle(.mino.mutedForeground)
        }
        .font(.mino.footnote)
        .lineLimit(1)
        .padding(.horizontal, Space.medium)
        .padding(.vertical, Space.small)
        .background(.mino.muted, in: .capsule)
        .foregroundStyle(.mino.foreground)
    }
}

#Preview {
    @Previewable @State var choice: ModelChoice? = Sample.choice
    ModelMenu(choice: $choice, catalogs: Sample.catalogs)
}
