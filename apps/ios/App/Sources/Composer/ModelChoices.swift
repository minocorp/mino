import MinoCore

enum ModelChoices {
    static func model(for choice: ModelChoice?, in catalogs: [AgentCatalog]) -> Model? {
        guard let choice else { return nil }
        let catalog = catalogs.first { $0.agent == choice.agent }
        return catalog?.models.first { $0.id == choice.model }
    }

    static func choose(_ model: Model, agent: Agent, effort: String?) -> ModelChoice {
        ModelChoice(agent: agent, model: model.id, effort: fit(model, effort))
    }

    static func starting(in catalogs: [AgentCatalog], last: ModelChoice?) -> ModelChoice? {
        if let last, let known = model(for: last, in: catalogs) {
            return choose(known, agent: last.agent, effort: last.effort)
        }
        guard let catalog = catalogs.first(where: { !$0.models.isEmpty }) else { return nil }
        guard let model = catalog.models.first(where: \.isDefault) ?? catalog.models.first else {
            return nil
        }
        return choose(model, agent: catalog.agent, effort: nil)
    }

    private static func fit(_ model: Model, _ effort: String?) -> String? {
        let wanted = effort ?? model.defaultEffort ?? usualEffort
        return model.efforts.contains(wanted) ? wanted : model.efforts.last
    }

    private static let usualEffort = "high"
}
