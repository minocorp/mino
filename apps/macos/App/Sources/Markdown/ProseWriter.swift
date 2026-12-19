import AppKit
import DesignSystem
import MinoCore

struct ProseContext {
    var indent: CGFloat = 0
    var gap: CGFloat = ProseStyle.blockGap
    var bars: QuoteBars?
    var isMuted = false
    var marker: NSAttributedString?
}

struct ProseWriter {
    private var pieces: [MarkdownPiece] = []
    private var prose = NSMutableAttributedString()
    private var proseSpacing: CGFloat = 0
    private var proseIndent: CGFloat = 0
    private var gap: CGFloat = 0

    mutating func write(_ blocks: [MarkdownBlock], in context: ProseContext) {
        var context = context
        for block in blocks {
            write(block, in: context)
            context.marker = nil
            gap = context.gap
        }
    }

    mutating func finish() -> [MarkdownPiece] {
        flush()
        return pieces
    }

    private mutating func write(_ block: MarkdownBlock, in context: ProseContext) {
        switch block {
        case .paragraph(let runs):
            paragraph(runs, weight: .regular, in: context)
        case .heading(let level, let runs):
            paragraph(runs, weight: level <= 2 ? .semibold : .medium, in: context)
        case .list(let start, let items):
            list(items, start: start, in: context)
        case .quote(let blocks):
            quote(blocks, in: context)
        case .code(_, let lines):
            emit(.code(lines), in: context)
        case .table(let alignments, let header, let rows):
            emit(
                .table(MarkdownTable(alignments: alignments, header: header, rows: rows)),
                in: context,
            )
        case .rule:
            emit(.rule, in: context)
        }
    }

    private mutating func list(
        _ items: [MarkdownListItem],
        start: UInt64?,
        in context: ProseContext,
    ) {
        for (index, item) in items.enumerated() {
            var inner = context
            inner.indent = context.indent + ProseStyle.listIndent
            inner.gap = ProseStyle.listGap
            inner.marker = marker(for: item, number: start.map { $0 + UInt64(index) }, in: context)
            if index > 0 {
                gap = ProseStyle.listGap
            }
            write(item.blocks, in: inner)
        }
    }

    private mutating func quote(_ blocks: [MarkdownBlock], in context: ProseContext) {
        var inner = context
        let positions = (context.bars?.positions ?? []) + [context.indent]
        inner.bars = QuoteBars(positions: positions, color: ProseStyle.bar)
        inner.indent = context.indent + ProseStyle.quoteIndent
        inner.isMuted = true
        write(blocks, in: inner)
    }

    private mutating func paragraph(
        _ runs: [MarkdownRun],
        weight: Typeface.Weight,
        in context: ProseContext,
    ) {
        let font = Typeface.sans(TypeScale.body, weight: weight)
        let lift = ProseStyle.lift(for: font, lineHeight: TypeScale.readingLine)
        if prose.length == 0 {
            proseSpacing = pieces.isEmpty ? 0 : gap
            proseIndent = 0
        } else {
            prose.append(NSAttributedString(string: "\n"))
        }
        let start = prose.length
        let first = context.marker == nil ? context.indent : context.indent - ProseStyle.listIndent
        if let marker = context.marker {
            prose.append(marker)
        }
        let color = context.isMuted ? ProseStyle.muted : ProseStyle.foreground
        prose.append(InlineWriter.runs(runs, font: font, color: color))
        let range = NSRange(location: start, length: prose.length - start)
        let before = start == 0 ? 0 : gap
        prose.addAttributes(
            [
                .paragraphStyle: ProseStyle.paragraph(
                    first: first,
                    rest: context.indent,
                    before: before,
                ),
                .baselineOffset: lift,
            ],
            range: range,
        )
        if let bars = context.bars {
            prose.addAttribute(.proseQuote, value: bars, range: range)
        }
    }

    private func marker(
        for item: MarkdownListItem,
        number: UInt64?,
        in context: ProseContext,
    ) -> NSAttributedString {
        let color = context.isMuted ? ProseStyle.muted : ProseStyle.foreground
        let text = NSMutableAttributedString(string: "\t")
        if let task = item.task {
            text.append(TaskMark.attachment(task))
        } else {
            let label = number.map { "\($0)." } ?? "•"
            text.append(
                NSAttributedString(
                    string: label,
                    attributes: [.font: ProseStyle.body, .foregroundColor: color],
                )
            )
        }
        text.append(NSAttributedString(string: "\t"))
        return text
    }

    private mutating func emit(_ kind: MarkdownPiece.Kind, in context: ProseContext) {
        flush()
        let spacing = pieces.isEmpty ? 0 : gap
        pieces.append(
            MarkdownPiece(id: pieces.count, kind: kind, spacing: spacing, indent: context.indent)
        )
    }

    private mutating func flush() {
        guard prose.length > 0 else { return }
        pieces.append(
            MarkdownPiece(
                id: pieces.count,
                kind: .prose(prose),
                spacing: proseSpacing,
                indent: proseIndent,
            )
        )
        prose = NSMutableAttributedString()
    }
}

enum TaskMark {
    static func attachment(_ task: MarkdownTask) -> NSAttributedString {
        let name = task == .done ? "checkmark.square.fill" : "square"
        let color = task == .done ? ProseStyle.primary : ProseStyle.muted
        let configuration =
            NSImage.SymbolConfiguration(pointSize: TypeScale.body - 1, weight: .regular)
            .applying(NSImage.SymbolConfiguration(paletteColors: [color]))
        let attachment = NSTextAttachment()
        attachment.image = NSImage(systemSymbolName: name, accessibilityDescription: nil)?
            .withSymbolConfiguration(configuration)
        return NSAttributedString(attachment: attachment)
    }
}

enum InlineWriter {
    static func runs(_ runs: [MarkdownRun], font: NSFont, color: NSColor) -> NSAttributedString {
        let text = NSMutableAttributedString()
        for run in runs {
            if run.marks.contains(.code), text.length > 0 {
                text.addAttribute(
                    .kern,
                    value: ProseGeometry.codePadding,
                    range: NSRange(location: text.length - 1, length: 1),
                )
            }
            text.append(piece(run, font: font, color: color))
        }
        return text
    }

    private static func piece(
        _ run: MarkdownRun,
        font: NSFont,
        color: NSColor,
    ) -> NSAttributedString {
        let isCode = run.marks.contains(.code)
        var attributes: [NSAttributedString.Key: Any] = [
            .font: styled(font, marks: run.marks),
            .foregroundColor: color,
        ]
        if run.marks.contains(.emphasis) {
            attributes[.obliqueness] = ProseStyle.italicSlant
        }
        if run.marks.contains(.strikethrough) {
            attributes[.strikethroughStyle] = NSUnderlineStyle.single.rawValue
        }
        if isCode {
            attributes[.proseCode] = ProseStyle.codeFill
        }
        if let link = run.link {
            if let url = URL(string: link), url.isWebAddress {
                attributes[.link] = url
            } else {
                attributes[.font] = Typeface.sans(font.pointSize, weight: .medium)
                attributes[.toolTip] = link
            }
        }
        let text = NSMutableAttributedString(string: run.text, attributes: attributes)
        if isCode, text.length > 0 {
            text.addAttribute(
                .kern,
                value: ProseGeometry.codePadding,
                range: NSRange(location: text.length - 1, length: 1),
            )
        }
        return text
    }

    private static func styled(_ font: NSFont, marks: [MarkdownMark]) -> NSFont {
        if marks.contains(.code) {
            return marks.contains(.strong)
                ? Typeface.mono(TypeScale.code, weight: .semibold) : ProseStyle.code
        }
        if marks.contains(.strong) {
            return Typeface.sans(font.pointSize, weight: .semibold)
        }
        return font
    }
}
