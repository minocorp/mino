import MinoCore

struct TurnContent: Identifiable, Equatable {
    let outline: TurnOutline
    let texts: [UInt64: [MarkdownBlock]]

    var id: UInt64 {
        outline.id
    }
}

struct ParsedText: Sendable {
    let source: String
    let blocks: [MarkdownBlock]
}

nonisolated struct TextSource: Sendable {
    let id: UInt64
    let text: String
}

extension TurnOutline {
    nonisolated var textSources: [TextSource] {
        rows.flatMap { row -> [TextSource] in
            switch row {
            case .text(let id, let text):
                [TextSource(id: id, text: text)]
            case .work(_, _, let blocks):
                blocks.compactMap { block in
                    guard case .text(let id, let text) = block else { return nil }
                    return TextSource(id: id, text: text)
                }
            case .message, .steps, .agents, .images, .asked:
                []
            }
        }
    }
}
