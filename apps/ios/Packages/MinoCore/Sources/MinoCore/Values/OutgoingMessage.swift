public struct SendKey: Hashable, Sendable {
    public let rawValue: String

    public init(rawValue: String) {
        self.rawValue = rawValue
    }
}

public struct OutgoingMessage: Sendable {
    public let key: SendKey
    public let draft: Draft
    public let choice: ModelChoice
    public let delivery: SendDelivery

    public init(key: SendKey, draft: Draft, choice: ModelChoice, delivery: SendDelivery) {
        self.key = key
        self.draft = draft
        self.choice = choice
        self.delivery = delivery
    }
}
