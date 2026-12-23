import MinoCore

struct HomeBoard: Equatable {
    let cards: [InboxItem]
    let furtherResults: [InboxItem]
    let working: [InboxItem]
    let earlier: [InboxItem]

    init(items: [InboxItem]) {
        let waiting = Self.waiting(in: items)
        cards = Array(waiting.prefix(Self.cardLimit))
        furtherResults = Array(waiting.dropFirst(Self.cardLimit))
        working = items.filter { $0.tone == .working }
        let quiet = items.filter { $0.tone == nil || $0.isConfirmedFailure }
            .sorted { $0.session.updatedAtMs > $1.session.updatedAtMs }
        earlier = quiet.filter(\.session.isPinned) + quiet.filter { !$0.session.isPinned }
    }

    static func waiting(in items: [InboxItem]) -> [InboxItem] {
        let order: [InboxItem.Tone] = [.question, .failed, .unread]
        return order.flatMap { tone in
            items.filter { $0.tone == tone && !$0.isConfirmedFailure }
                .sorted { $0.session.updatedAtMs > $1.session.updatedAtMs }
        }
    }

    private static let cardLimit = 5
}
