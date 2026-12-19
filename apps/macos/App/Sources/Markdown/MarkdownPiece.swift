import AppKit
import MinoCore

struct MarkdownTable {
    let alignments: [MarkdownAlignment]
    let header: [MarkdownCell]
    let rows: [MarkdownRow]
}

struct MarkdownPiece: Identifiable {
    enum Kind {
        case prose(NSAttributedString)
        case code([CodeLine])
        case table(MarkdownTable)
        case rule
    }

    let id: Int
    let kind: Kind
    let spacing: CGFloat
    let indent: CGFloat
}

enum Markdown {
    static func pieces(_ blocks: [MarkdownBlock]) -> [MarkdownPiece] {
        var writer = ProseWriter()
        writer.write(blocks, in: ProseContext())
        return writer.finish()
    }
}
