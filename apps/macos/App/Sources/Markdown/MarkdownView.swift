import DesignSystem
import MinoCore
import SwiftUI

struct MarkdownView: View {
    let pieces: [MarkdownPiece]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(pieces) { piece in
                PieceView(piece: piece)
                    .padding(.leading, piece.indent)
                    .padding(.top, piece.spacing)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct PieceView: View {
    let piece: MarkdownPiece

    var body: some View {
        switch piece.kind {
        case .prose(let text):
            ProseView(text: text)
                .frame(maxWidth: .infinity, alignment: .leading)
        case .code(let lines):
            CodeBlockView(lines: lines)
        case .table(let table):
            TableBlockView(table: table)
        case .rule:
            Rectangle()
                .fill(.mino.border)
                .frame(height: 1)
                .padding(.vertical, Space.extraSmall)
        }
    }
}

struct CodeBlockView: View {
    let lines: [CodeLine]
    @Environment(\.colorScheme) private var colorScheme
    @State private var isHovered = false

    var body: some View {
        ScrollView(.horizontal) {
            Text(CodeText.attributed(lines))
                .font(.mino.code)
                .lineSpacing(Self.lineSpacing)
                .textSelection(.enabled)
                .fixedSize()
                .padding(Space.medium)
        }
        .scrollIndicators(.automatic)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(colorScheme == .dark ? Color.mino.input.opacity(Self.fillOpacity) : .clear)
        .clipShape(.rect(cornerRadius: Radius.large))
        .overlay {
            RoundedRectangle(cornerRadius: Radius.large)
                .strokeBorder(.mino.input)
        }
        .overlay(alignment: .topTrailing) {
            CopyButton(text: CodeText.plain(lines))
                .background(.mino.background, in: .rect(cornerRadius: Radius.medium))
                .padding(Space.small)
                .opacity(isHovered ? 1 : 0)
        }
        .onHover { isHovered = $0 }
    }

    private static let lineSpacing = TypeScale.codeLine - TypeScale.code * 1.2
    private static let fillOpacity = 0.3
}

enum CodeText {
    static func attributed(_ lines: [CodeLine]) -> AttributedString {
        var text = AttributedString()
        for (index, line) in lines.enumerated() {
            if index > 0 {
                text.append(AttributedString("\n"))
            }
            for span in line.spans {
                var piece = AttributedString(span.text)
                if let role = span.role {
                    piece.foregroundColor = role.token.color
                }
                text.append(piece)
            }
        }
        return text
    }

    static func plain(_ lines: [CodeLine]) -> String {
        lines.map { $0.spans.map(\.text).joined() }.joined(separator: "\n")
    }
}

struct TableBlockView: View {
    let table: MarkdownTable

    var body: some View {
        ScrollView(.horizontal) {
            Grid(alignment: .topLeading, horizontalSpacing: 0, verticalSpacing: 0) {
                TableRow(cells: table.header, alignments: table.alignments, isHeader: true)
                ForEach(Array(table.rows.enumerated()), id: \.offset) { _, row in
                    TableRow(cells: row.cells, alignments: table.alignments, isHeader: false)
                }
            }
            .frame(minWidth: 0, alignment: .leading)
            .containerRelativeFrame(.horizontal, alignment: .leading) { width, _ in width }
        }
        .scrollIndicators(.automatic)
        .textSelection(.enabled)
    }
}

private struct TableRow: View {
    let cells: [MarkdownCell]
    let alignments: [MarkdownAlignment]
    let isHeader: Bool

    var body: some View {
        GridRow {
            ForEach(Array(cells.enumerated()), id: \.offset) { index, cell in
                Text(InlineText.attributed(cell.runs))
                    .fontWeight(isHeader ? .medium : .regular)
                    .frame(minHeight: TypeScale.readingLine)
                    .lineSpacing(TypeScale.readingLine - TypeScale.body * Self.natural)
                    .padding(.vertical, Space.small)
                    .padding(.trailing, Space.large)
                    .gridColumnAlignment(alignment(at: index))
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .overlay(alignment: .bottom) {
                        Rectangle()
                            .fill(.mino.border)
                            .frame(height: 1)
                    }
            }
        }
    }

    private func alignment(at index: Int) -> HorizontalAlignment {
        guard alignments.indices.contains(index) else { return .leading }
        switch alignments[index] {
        case .leading:
            return .leading
        case .center:
            return .center
        case .trailing:
            return .trailing
        }
    }

    private static let natural = 1.2
}

enum InlineText {
    static func attributed(_ runs: [MarkdownRun]) -> AttributedString {
        var text = AttributedString()
        for run in runs {
            var piece = AttributedString(run.text)
            if run.marks.contains(.code) {
                piece.font = .mino.code
                piece.backgroundColor = .mino.muted
            } else if run.marks.contains(.strong) {
                piece.font = .mino.body.weight(.semibold)
            }
            if run.marks.contains(.emphasis) {
                piece.inlinePresentationIntent = .emphasized
            }
            if run.marks.contains(.strikethrough) {
                piece.strikethroughStyle = .single
            }
            if let link = run.link, let url = URL(string: link), url.isWebAddress {
                piece.link = url
                piece.underlineStyle = .single
            }
            text.append(piece)
        }
        return text
    }
}

struct CopyButton: View {
    let text: String
    var side: CGFloat = Self.defaultSide
    @State private var isCopied = false

    var body: some View {
        IconButton(
            symbol: isCopied ? "checkmark" : "doc.on.doc",
            label: isCopied ? .copied : .copy,
            side: side,
        ) {
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(text, forType: .string)
            isCopied = true
        }
        .task(id: isCopied) {
            guard isCopied else { return }
            try? await Task.sleep(for: Self.shown)
            isCopied = false
        }
    }

    static let defaultSide: CGFloat = 26
    private static let shown = Duration.seconds(2)
}
