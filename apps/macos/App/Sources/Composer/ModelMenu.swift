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
        MenuTrigger(
            id: "composer-model",
            placement: .aboveLeading,
            contour: .capsule,
            hasSurface: false,
        ) { _ in
            ModelTriggerLabel(choice: choice, model: model)
        } content: {
            ModelMenuContent(
                catalogs: catalogs,
                choice: choice,
                chosenModel: model,
                choose: choose,
            )
        }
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
                .fontWeight(.medium)
                .foregroundStyle(.mino.foreground)
                .lineLimit(1)
            if let effort = choice?.effort {
                Text(verbatim: EffortName.text(effort))
                    .fontWeight(.regular)
                    .foregroundStyle(.mino.mutedForeground)
                    .lineLimit(1)
            }
            Image(systemName: "chevron.down")
                .font(.system(size: Self.chevron, weight: .medium))
                .foregroundStyle(.mino.mutedForeground)
        }
        .padding(.horizontal, Space.small + 2)
        .frame(height: Self.height)
    }

    private static let height: CGFloat = 28
    private static let mark: CGFloat = 14
    private static let chevron: CGFloat = 9.5
}

private struct ListedModel: Identifiable {
    let id: String
    let index: Int
    let agent: Agent
    let model: Model
}

private struct ModelMenuContent: View {
    let catalogs: [AgentCatalog]
    let choice: ModelChoice?
    let chosenModel: Model?
    let choose: (ModelChoice) -> Void
    @Environment(AppModel.self) private var app
    @State private var hoveredID: String?
    @State private var modelsHeight: CGFloat = 0

    var body: some View {
        let entries = listedEntries
        let hovered = entries.first { $0.id == hoveredID && $0.model.efforts.count > 1 }
        HStack(alignment: .bottom, spacing: 0) {
            MenuSurface {
                VStack(alignment: .leading, spacing: 1) {
                    ForEach(entries) { entry in
                        let isChosen =
                            entry.model == chosenModel && choice?.agent == entry.agent
                        ModelRow(
                            entry: entry,
                            isChosen: isChosen,
                            isActive: hovered?.id == entry.id,
                            onEnter: { hoveredID = entry.id },
                            pick: {
                                app.menus.close()
                                choose(
                                    ModelChoices.choose(
                                        entry.agent,
                                        model: entry.model,
                                        effort: choice?.effort,
                                    )
                                )
                            },
                        )
                    }
                    ForEach(catalogs.filter { $0.error != nil }) { catalog in
                        if let error = catalog.error {
                            ModelErrorRow(catalog: catalog, error: error)
                        }
                    }
                }
                .frame(width: Self.width)
            }
            .onGeometryChange(for: CGFloat.self) {
                $0.size.height
            } action: {
                modelsHeight = $0
            }
            if let hovered {
                let isChosen = hovered.model == chosenModel && choice?.agent == hovered.agent
                EffortFlyout(
                    efforts: hovered.model.efforts,
                    chosenEffort: isChosen ? choice?.effort : nil,
                    bottomOffset: effortBottomOffset(for: hovered),
                ) { effort in
                    app.menus.close()
                    choose(
                        ModelChoices.choose(hovered.agent, model: hovered.model, effort: effort)
                    )
                }
                .transition(.opacity)
            }
        }
        .onHover { isOver in
            if !isOver {
                hoveredID = nil
            }
        }
        .animation(.snappy(duration: Self.flyoutAnimation), value: hovered?.id)
    }

    private var listedEntries: [ListedModel] {
        var result: [ListedModel] = []
        for catalog in catalogs {
            for model in catalog.models {
                result.append(
                    ListedModel(
                        id: "\(catalog.agent.name)-\(model.id)",
                        index: result.count,
                        agent: catalog.agent,
                        model: model,
                    )
                )
            }
        }
        return result
    }

    private func effortBottomOffset(for entry: ListedModel) -> CGFloat {
        let top = CGFloat(entry.index) * Self.rowPitch
        let flyoutHeight = CGFloat(entry.model.efforts.count) * Self.rowPitch + Self.surfaceInset
        return max(0, modelsHeight - top - flyoutHeight)
    }

    private static let width: CGFloat = 232
    private static let rowPitch: CGFloat = 30
    private static let surfaceInset: CGFloat = 10
    private static let flyoutAnimation = 0.12
}

private struct ModelRow: View {
    let entry: ListedModel
    let isChosen: Bool
    let isActive: Bool
    let onEnter: () -> Void
    let pick: () -> Void

    var body: some View {
        Button(action: pick) {
            HStack(spacing: Space.small) {
                AgentMark(agent: entry.agent)
                    .frame(width: Self.mark, height: Self.mark)
                Text(verbatim: entry.model.name)
                    .lineLimit(1)
                Spacer(minLength: Space.small)
                if isChosen {
                    Image(systemName: "checkmark")
                        .font(.system(size: Self.checkSize, weight: .medium))
                }
                if entry.model.efforts.count > 1 {
                    Image(systemName: "chevron.right")
                        .font(.system(size: Self.chevronSize, weight: .medium))
                        .foregroundStyle(.mino.mutedForeground)
                }
            }
            .foregroundStyle(.mino.foreground)
            .padding(.horizontal, Space.small + 1)
            .frame(maxWidth: .infinity, minHeight: Self.height, alignment: .leading)
        }
        .buttonStyle(
            .surface(isSelected: isActive, cornerRadius: Radius.medium, fill: .mino.accent)
        )
        .onHover { isOver in
            if isOver {
                onEnter()
            }
        }
    }

    private static let height: CGFloat = 29
    private static let mark: CGFloat = 14
    private static let checkSize: CGFloat = 11
    private static let chevronSize: CGFloat = 10
}

private struct EffortFlyout: View {
    let efforts: [String]
    let chosenEffort: String?
    let bottomOffset: CGFloat
    let pick: (String) -> Void

    var body: some View {
        MenuSurface {
            VStack(alignment: .leading, spacing: 1) {
                ForEach(efforts, id: \.self) { effort in
                    MenuItemButton(
                        verbatim: EffortName.text(effort),
                        isChecked: chosenEffort == effort,
                    ) {
                        pick(effort)
                    }
                }
            }
            .frame(width: Self.width)
        }
        .padding(.leading, Self.gap)
        .padding(.bottom, bottomOffset)
        .contentShape(.rect)
    }

    private static let width: CGFloat = 128
    private static let gap: CGFloat = 6
}

private struct ModelErrorRow: View {
    let catalog: AgentCatalog
    let error: String

    var body: some View {
        HStack(spacing: Space.small) {
            AgentMark(agent: catalog.agent)
                .frame(width: Self.mark, height: Self.mark)
            Text(verbatim: "\(catalog.name) — \(error)")
                .font(.mino.caption)
                .lineLimit(1)
        }
        .foregroundStyle(.mino.mutedForeground)
        .opacity(Self.opacity)
        .padding(.horizontal, Space.small + 1)
        .frame(maxWidth: .infinity, minHeight: Self.height, alignment: .leading)
    }

    private static let mark: CGFloat = 14
    private static let height: CGFloat = 26
    private static let opacity = 0.6
}
