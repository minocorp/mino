import DesignSystem
import MinoCore
import SwiftUI

struct CodeText {
    let lines: [CodeLine]

    var attributed: AttributedString {
        var text = AttributedString()
        for (index, line) in lines.enumerated() {
            if index > 0 {
                text.append(AttributedString("\n"))
            }
            for span in line.spans {
                var piece = AttributedString(span.text)
                piece.foregroundColor = span.role?.color ?? .mino.foreground
                text.append(piece)
            }
        }
        return text
    }
}

extension CodeLine {
    var text: String {
        spans.map(\.text).joined()
    }
}

extension SyntaxRole {
    var color: Color {
        switch self {
        case .keyword:
            .mino.syntaxKeyword
        case .string:
            .mino.syntaxString
        case .comment:
            .mino.syntaxComment
        case .constant:
            .mino.syntaxConstant
        case .function:
            .mino.syntaxFunction
        case .type:
            .mino.syntaxType
        case .tag:
            .mino.syntaxTag
        case .inserted:
            .mino.syntaxInserted
        case .deleted:
            .mino.syntaxDeleted
        }
    }
}
