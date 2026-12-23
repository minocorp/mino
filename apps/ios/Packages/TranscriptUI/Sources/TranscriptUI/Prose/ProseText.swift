import DesignSystem
import MinoCore
import SwiftUI

public struct ProseText: View {
    private let pieces: [ProsePiece]
    private let style: ProseStyle

    public init(runs: [MarkdownRun], style: ProseStyle = .body) {
        pieces = ProsePiece.pieces(of: runs)
        self.style = style
    }

    public init(markdown: String, style: ProseStyle = .body) {
        pieces = ProsePiece.pieces(of: markdown)
        self.style = style
    }

    public var body: some View {
        text
            .font(style.font)
            .lineSpacing(style.lineSpacing)
            .textRenderer(CodeChipRenderer())
    }

    private var text: Text {
        var result = Text(verbatim: "")
        for (index, piece) in pieces.enumerated() {
            let isBeforeCode = pieces.indices.contains(index + 1) && pieces[index + 1].isCode
            let part = Text(attributed(piece, isBeforeCode: isBeforeCode))
            let marked = piece.isCode ? part.customAttribute(CodeChip()) : part
            let joined: LocalizedStringKey = "\(result)\(marked)"
            result = Text(joined)
        }
        return result
    }

    private func attributed(_ piece: ProsePiece, isBeforeCode: Bool) -> AttributedString {
        var text = AttributedString(piece.text)
        for mark in piece.marks {
            switch mark {
            case .strong:
                text.font = style.strong
            case .emphasis:
                text.inlinePresentationIntent = .emphasized
            case .strikethrough:
                text.strikethroughStyle = .single
            case .code:
                text.font = .mino.code
            }
        }
        if let link = piece.link {
            text.link = link
            text.foregroundColor = .mino.foreground
            text.underlineStyle = .single
        }
        if piece.isCode || isBeforeCode, !piece.text.isEmpty {
            let last = text.characters.index(before: text.endIndex)
            text[last..<text.endIndex].kern = CodeChipRenderer.inset
        }
        return text
    }
}

#Preview {
    ProseText(markdown: "Set `RETRY_LIMIT` to **three** before the *next* release.")
        .padding(Space.large)
}
