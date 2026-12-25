import MinoCore

struct TurnContent: Identifiable, Equatable {
    let outline: TurnOutline
    let texts: [UInt64: [MarkdownBlock]]

    var id: UInt64 {
        outline.id
    }
}

nonisolated struct ParsedText: Sendable {
    let source: String
    let parser: MarkdownStreamParser
    let settled: [MarkdownBlock]
    let tail: MarkdownBlock?
    let isFinished: Bool

    var blocks: [MarkdownBlock] {
        guard let tail else { return settled }
        return settled + [tail]
    }
}

nonisolated struct TextSource: Sendable {
    let id: UInt64
    let text: String
    let isFinal: Bool
}

extension TurnOutline {
    nonisolated var textSources: [TextSource] {
        let isFinal = ending != nil
        return rows.flatMap { row -> [TextSource] in
            switch row {
            case .text(let id, let text):
                [TextSource(id: id, text: text, isFinal: isFinal)]
            case .work(_, _, let blocks):
                blocks.compactMap { block in
                    guard case .text(let id, let text) = block else { return nil }
                    return TextSource(id: id, text: text, isFinal: isFinal)
                }
            case .message, .steps, .agents, .images, .asked:
                []
            }
        }
    }
}
