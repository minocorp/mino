import MinoCore

struct TurnContent: Identifiable {
    let outline: TurnOutline
    let pieces: [UInt64: [MarkdownPiece]]

    var id: UInt64 {
        outline.id
    }

    var mineEnd: Int {
        (outline.rows.lastIndex { $0.isMine } ?? -1) + 1
    }

    var earlierRows: ArraySlice<Row> {
        outline.rows[..<mineEnd]
    }

    var replyRows: ArraySlice<Row> {
        outline.rows[mineEnd...]
    }

    var isOver: Bool {
        outline.ending != nil
    }

    var replyText: String? {
        guard isOver else { return nil }
        let texts = replyRows.compactMap { row -> String? in
            guard case .text(_, let text) = row else { return nil }
            return text
        }
        return texts.isEmpty ? nil : texts.joined(separator: "\n\n")
    }

    var failure: String? {
        guard case .failed(let message) = outline.ending else { return nil }
        return message
    }
}

nonisolated struct ParsedText: Sendable {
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
            case .message, .steps, .asked:
                []
            }
        }
    }
}

extension Row {
    var isMine: Bool {
        switch self {
        case .message, .asked:
            true
        case .text, .steps, .work:
            false
        }
    }
}
