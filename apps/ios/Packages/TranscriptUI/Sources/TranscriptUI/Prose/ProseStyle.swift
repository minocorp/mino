import DesignSystem
import SwiftUI

public struct ProseStyle {
    let font: Font
    let strong: Font
    let lineSpacing: CGFloat

    public static let body = Self(
        font: .mino.body,
        strong: .mino.headline,
        lineSpacing: ReadingLine.body,
    )
    public static let bodyMedium = Self(
        font: .mino.bodyMedium,
        strong: .mino.headline,
        lineSpacing: ReadingLine.compact,
    )
    public static let preview = Self(
        font: .mino.body,
        strong: .mino.headline,
        lineSpacing: ReadingLine.compact,
    )
    public static let callout = Self(
        font: .mino.callout,
        strong: .mino.calloutMedium,
        lineSpacing: ReadingLine.compact,
    )
    public static let footnote = Self(
        font: .mino.footnote,
        strong: .mino.footnoteMedium,
        lineSpacing: ReadingLine.compact,
    )
    static let tableHeader = Self(
        font: .mino.footnoteMedium,
        strong: .mino.footnoteMedium,
        lineSpacing: ReadingLine.compact,
    )

    static func heading(level: UInt8) -> Self {
        let fonts: [Font] = [.mino.title, .mino.subtitle, .mino.headline]
        let font = fonts[min(Int(max(level, 1)), fonts.count) - 1]
        return Self(font: font, strong: font, lineSpacing: ReadingLine.compact)
    }
}
