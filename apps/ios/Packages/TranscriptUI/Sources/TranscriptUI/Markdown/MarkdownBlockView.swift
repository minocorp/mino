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
            ProseText(runs: runs)
                .textSelection(.enabled)
        case .heading(let level, let runs):
            ProseText(runs: runs, style: .heading(level: level))
                .textSelection(.enabled)
                .padding(.top, Space.small)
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
            Hairline()
                .padding(.vertical, Space.small)
        }
    }
}
