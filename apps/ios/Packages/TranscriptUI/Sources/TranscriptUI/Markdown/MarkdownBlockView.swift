import DesignSystem
import MinoCore
import SwiftUI

public struct MarkdownBlockView: View {
    let block: MarkdownBlock

    public init(block: MarkdownBlock) {
        self.block = block
    }

    public var body: some View {
        switch block {
        case .paragraph(let runs):
            Text(MarkdownText(runs: runs).attributed)
                .font(.mino.body)
        case .heading(let level, let runs):
            Text(MarkdownText(runs: runs).attributed)
                .font(headingFont(level: level))
                .accessibilityAddTraits(.isHeader)
        case .list(let start, let items):
            MarkdownListView(start: start, items: items)
        case .quote(let blocks):
            MarkdownQuoteView(blocks: blocks)
        case .code(let language, let lines):
            CodeBlockView(language: language, lines: lines)
        case .table(let alignments, let header, let rows):
            MarkdownTableView(alignments: alignments, header: header, rows: rows)
        case .rule:
            Rectangle()
                .fill(.mino.border)
                .frame(height: 1)
        }
    }

    private func headingFont(level: UInt8) -> Font {
        if level == 1 {
            return .mino.title.weight(.semibold)
        }
        if level == 2 {
            return .mino.headline
        }
        return .mino.body.weight(.semibold)
    }
}
