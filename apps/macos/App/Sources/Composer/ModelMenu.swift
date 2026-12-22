import DesignSystem
import MinoCore
import SwiftUI

enum ModelChoices {
    static func model(in catalogs: [AgentCatalog], for choice: ModelChoice) -> Model? {
        catalogs.first { $0.agent == choice.agent }?.models.first { $0.id == choice.model }
    }

    static func choose(_ agent: Agent, model: Model, effort: String?) -> ModelChoice {
        ModelChoice(agent: agent, model: model.id, effort: fit(model, effort: effort))
    }

    static func starting(_ catalogs: [AgentCatalog], last: ModelChoice?) -> ModelChoice? {
        if let last, let known = model(in: catalogs, for: last) {
            return choose(last.agent, model: known, effort: last.effort)
        }
        guard let catalog = catalogs.first(where: { !$0.models.isEmpty }),
            let model = catalog.models.first(where: \.isDefault) ?? catalog.models.first
        else { return nil }
        return choose(catalog.agent, model: model, effort: nil)
    }

    private static func fit(_ model: Model, effort: String?) -> String? {
        let wanted = effort ?? model.defaultEffort ?? usual
        return model.efforts.contains(wanted) ? wanted : model.efforts.last
    }

    private static let usual = "high"
}

enum EffortName {
    static func text(_ effort: String) -> String {
        names[effort].map { String(localized: $0) } ?? effort.sentenceCased
    }

    private static let names: [String: LocalizedStringResource] = [
        "minimal": .effortMinimal,
        "low": .effortLow,
        "medium": .effortMedium,
        "high": .effortHigh,
        "xhigh": .effortExtraHigh,
        "max": .effortMax,
    ]
}

struct ModelMenu: View {
    let catalogs: [AgentCatalog]
    let choice: ModelChoice?
    let choose: (ModelChoice) -> Void

    var body: some View {
        let model = choice.flatMap { ModelChoices.model(in: catalogs, for: $0) }
        Menu {
            ModelMenuItems(catalogs: catalogs, choice: choice, chosenModel: model, choose: choose)
        } label: {
            ModelTriggerLabel(choice: choice, model: model)
        }
        .menuStyle(.button)
        .buttonStyle(.mino(.ghost, size: .icon, contour: .capsule))
        .menuIndicator(.hidden)
        .fixedSize()
    }
}

private struct ModelTriggerLabel: View {
    let choice: ModelChoice?
    let model: Model?

    var body: some View {
        HStack(spacing: Space.extraSmall + 2) {
            if let choice {
                AgentMark(agent: choice.agent)
                    .frame(width: Self.mark, height: Self.mark)
            }
            Text(verbatim: model?.name ?? choice?.model ?? String(localized: .modelNone))
                .font(.mino.caption.weight(.medium))
                .foregroundStyle(.mino.foreground)
                .lineLimit(1)
            if let effort = choice?.effort {
                Text(verbatim: EffortName.text(effort))
                    .font(.mino.caption)
                    .foregroundStyle(.mino.mutedForeground)
                    .lineLimit(1)
            }
            Image(systemName: "chevron.down")
                .font(.system(size: Self.chevron, weight: .semibold))
                .foregroundStyle(.mino.mutedForeground)
        }
        .padding(.horizontal, Space.small + 1)
        .frame(height: Self.height)
    }

    private static let height: CGFloat = 26
    private static let mark: CGFloat = 13.5
    private static let chevron: CGFloat = 9
}

private struct ModelMenuItems: View {
    let catalogs: [AgentCatalog]
    let choice: ModelChoice?
    let chosenModel: Model?
    let choose: (ModelChoice) -> Void

    var body: some View {
        ForEach(catalogs) { catalog in
            ForEach(catalog.models) { listed in
                ModelMenuItem(
                    agent: catalog.agent,
                    listed: listed,
                    isChosen: listed == chosenModel && choice?.agent == catalog.agent,
                    chosenEffort: choice?.effort,
                    choose: choose,
                )
            }
        }
        ForEach(catalogs.filter { $0.error != nil }) { catalog in
            if let error = catalog.error {
                Button {
                } label: {
                    Label {
                        Text(verbatim: "\(catalog.name) — \(error)")
                    } icon: {
                        Image(nsImage: AgentMark.menuImage(for: catalog.agent))
                    }
                }
                .disabled(true)
            }
        }
    }
}

private struct ModelMenuItem: View {
    let agent: Agent
    let listed: Model
    let isChosen: Bool
    let chosenEffort: String?
    let choose: (ModelChoice) -> Void

    var body: some View {
        let icon = AgentMark.menuImage(for: agent)
        if listed.efforts.count > 1 {
            Menu {
                ForEach(listed.efforts, id: \.self) { effort in
                    Toggle(
                        isOn: Binding(
                            get: { isChosen && chosenEffort == effort },
                            set: { _ in
                                choose(ModelChoices.choose(agent, model: listed, effort: effort))
                            },
                        )
                    ) {
                        Text(verbatim: EffortName.text(effort))
                    }
                }
            } label: {
                Label {
                    Text(verbatim: listed.name)
                } icon: {
                    Image(nsImage: icon)
                }
            }
        } else {
            Toggle(
                isOn: Binding(
                    get: { isChosen },
                    set: { _ in
                        choose(ModelChoices.choose(agent, model: listed, effort: chosenEffort))
                    },
                )
            ) {
                Label {
                    Text(verbatim: listed.name)
                } icon: {
                    Image(nsImage: icon)
                }
            }
        }
    }
}
