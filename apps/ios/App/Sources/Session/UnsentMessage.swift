import MinoCore

struct UnsentMessage: Identifiable {
    let message: OutgoingMessage
    var failure: CoreError?

    var id: SendKey {
        message.key
    }
}
