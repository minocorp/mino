import AppKit
import DesignSystem
import MinoCore

nonisolated extension NSAttributedString.Key {
    static let proseCode = NSAttributedString.Key("ai.minocorp.mino.proseCode")
    static let proseQuote = NSAttributedString.Key("ai.minocorp.mino.proseQuote")
}

nonisolated final class QuoteBars: NSObject {
    let positions: [CGFloat]
    let color: NSColor

    init(positions: [CGFloat], color: NSColor) {
        self.positions = positions
        self.color = color
    }
}

nonisolated enum ProseGeometry {
    static let codePadding: CGFloat = 4
    static let codeRise: CGFloat = 2
    static let codeRadius = Radius.small
    static let quoteBar: CGFloat = 2
}

enum ProseStyle {
    static let listIndent: CGFloat = 24
    static let markerEnd: CGFloat = 17
    static let quoteIndent: CGFloat = 18
    static let blockGap: CGFloat = 12
    static let listGap: CGFloat = 4
    static let italicSlant = 0.18

    static var body: NSFont {
        Typeface.sans(TypeScale.body)
    }

    static var code: NSFont {
        Typeface.mono(TypeScale.code)
    }

    static var foreground: NSColor {
        MinoColorToken.foreground.nsColor
    }

    static var muted: NSColor {
        MinoColorToken.mutedForeground.nsColor
    }

    static var codeFill: NSColor {
        MinoColorToken.muted.nsColor
    }

    static var bar: NSColor {
        MinoColorToken.border.nsColor
    }

    static var primary: NSColor {
        MinoColorToken.primary.nsColor
    }

    static func lift(for font: NSFont, lineHeight: CGFloat) -> CGFloat {
        (lineHeight - (font.ascender - font.descender)) / 2
    }

    static func paragraph(
        first: CGFloat,
        rest: CGFloat,
        before: CGFloat,
        lineHeight: CGFloat = TypeScale.readingLine,
    ) -> NSParagraphStyle {
        let style = NSMutableParagraphStyle()
        style.minimumLineHeight = lineHeight
        style.maximumLineHeight = lineHeight
        style.firstLineHeadIndent = first
        style.headIndent = rest
        style.paragraphSpacingBefore = before
        style.lineBreakStrategy = .hangulWordPriority
        style.tabStops = [
            NSTextTab(textAlignment: .right, location: first + markerEnd),
            NSTextTab(textAlignment: .left, location: rest),
        ]
        return style
    }
}

extension SyntaxRole {
    var nsColor: NSColor {
        token.nsColor
    }

    var token: MinoColorToken {
        switch self {
        case .keyword:
            .syntaxKeyword
        case .string:
            .syntaxString
        case .comment:
            .syntaxComment
        case .constant:
            .syntaxConstant
        case .function:
            .syntaxFunction
        case .type:
            .syntaxType
        case .tag:
            .syntaxTag
        case .inserted:
            .syntaxInserted
        case .deleted:
            .syntaxDeleted
        }
    }
}
