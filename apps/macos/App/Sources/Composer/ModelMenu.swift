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
    @State private var isOpen = false

    var body: some View {
        let model = choice.flatMap { ModelChoices.model(in: catalogs, for: $0) }
        Button {
            isOpen.toggle()
        } label: {
            HStack(spacing: Space.extraSmall + 2) {
                if let choice {
                    AgentMark(agent: choice.agent)
                        .frame(width: Self.mark, height: Self.mark)
                }
                Text(verbatim: model?.name ?? choice?.model ?? String(localized: .modelNone))
                    .lineLimit(1)
                if let effort = choice?.effort {
                    Text(verbatim: EffortName.text(effort))
                        .fontWeight(.regular)
                        .foregroundStyle(.mino.mutedForeground)
                        .lineLimit(1)
                }
                Image(systemName: "chevron.down")
                    .font(.system(size: Self.chevron, weight: .semibold))
            }
            .padding(.horizontal, Space.small)
        }
        .buttonStyle(.mino(.ghost, size: .icon))
        .frame(height: Layout.controlHeight)
        .popover(isPresented: $isOpen, arrowEdge: .top) {
            ModelList(catalogs: catalogs, choice: choice, model: model, choose: choose)
        }
    }

    private static let mark: CGFloat = 16
    private static let chevron: CGFloat = 10
}

private struct ModelList: View {
    let catalogs: [AgentCatalog]
    let choice: ModelChoice?
    let model: Model?
    let choose: (ModelChoice) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(catalogs) { catalog in
                HStack(spacing: Space.extraSmall + 2) {
                    AgentMark(agent: catalog.agent)
                        .frame(width: Self.mark, height: Self.mark)
                    Text(verbatim: catalog.name)
                }
                .font(.mino.caption.weight(.medium))
                .foregroundStyle(.mino.mutedForeground)
                .padding(.horizontal, Space.small)
                .padding(.vertical, Space.extraSmall + 2)
                if let error = catalog.error {
                    Text(verbatim: error)
                        .font(.mino.caption)
                        .foregroundStyle(.mino.mutedForeground)
                        .padding(.horizontal, Space.small)
                        .padding(.bottom, Space.extraSmall + 2)
                }
                ForEach(catalog.models) { listed in
                    ModelRow(name: listed.name, isChosen: listed == model) {
                        choose(
                            ModelChoices.choose(
                                catalog.agent,
                                model: listed,
                                effort: choice?.effort,
                            )
                        )
                    }
                }
            }
            if let choice, let model, model.efforts.count > 1 {
                EffortPicker(efforts: model.efforts, effort: choice.effort) { effort in
                    choose(ModelChoice(agent: choice.agent, model: choice.model, effort: effort))
                }
            }
        }
        .padding(Space.extraSmall)
        .frame(width: Self.width)
    }

    private static let width: CGFloat = 248
    private static let mark: CGFloat = 14
}

private struct ModelRow: View {
    let name: String
    let isChosen: Bool
    let choose: () -> Void

    var body: some View {
        ListButton(action: choose) {
            Text(verbatim: name)
            Spacer(minLength: Space.small)
            if isChosen {
                Image(systemName: "checkmark")
            }
        }
    }
}

private struct EffortPicker: View {
    let efforts: [String]
    let effort: String?
    let choose: (String) -> Void

    var body: some View {
        let level = efforts.firstIndex(of: effort ?? "") ?? 0
        VStack(alignment: .leading, spacing: Space.small) {
            HStack {
                Text(.effortTitle)
                    .foregroundStyle(.mino.mutedForeground)
                Spacer()
                Text(verbatim: EffortName.text(efforts[level]))
                    .fontWeight(.medium)
            }
            Slider(
                value: Binding(
                    get: { Double(level) },
                    set: { choose(efforts[Int($0.rounded())]) },
                ),
                in: 0...Double(efforts.count - 1),
                step: 1,
            )
            .labelsHidden()
            .accessibilityLabel(Text(.effortTitle))
        }
        .padding(.horizontal, Space.medium - Space.extraSmall)
        .padding(.top, Space.medium - 2)
        .padding(.bottom, Space.small)
        .overlay(alignment: .top) {
            Rectangle()
                .fill(.mino.border)
                .frame(height: 1)
                .padding(.horizontal, -Space.extraSmall)
        }
        .padding(.top, Space.extraSmall)
    }
}
