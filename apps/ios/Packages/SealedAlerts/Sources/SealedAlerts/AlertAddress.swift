public struct AlertAddress: Hashable, Sendable {
    public let computer: String
    public let session: String

    public init(computer: String, session: String) {
        self.computer = computer
        self.session = session
    }

    public init?(userInfo: [AnyHashable: Any]) {
        guard let computer = userInfo[Self.computerKey] as? String,
            let session = userInfo[Self.sessionKey] as? String
        else { return nil }
        self.init(computer: computer, session: session)
    }

    public var userInfo: [String: String] {
        [Self.computerKey: computer, Self.sessionKey: session]
    }

    private static let computerKey = "computer"
    private static let sessionKey = "session"
}
