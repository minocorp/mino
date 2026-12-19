import SwiftUI

#if os(macOS)
public struct MinoFonts: Sendable {
    public var title: Font { sans(TypeScale.title).weight(.semibold) }
    public var body: Font { sans(TypeScale.body) }
    public var caption: Font { sans(TypeScale.caption) }
    public var code: Font { .system(size: TypeScale.code, design: .monospaced) }

    private func sans(_ size: CGFloat) -> Font {
        .custom(TypeScale.family, fixedSize: size)
    }
}

nonisolated public enum TypeScale {
    public static let family = "Pretendard"
    public static let title: CGFloat = 16
    public static let body: CGFloat = 14
    public static let caption: CGFloat = 12
    public static let code: CGFloat = 12
    public static let titleLine: CGFloat = 24
    public static let bodyLine: CGFloat = 20
    public static let readingLine: CGFloat = 22.75
    public static let captionLine: CGFloat = 16
    public static let codeLine: CGFloat = 19.5
}
#else
public struct MinoFonts: Sendable {
    public var largeTitle: Font { .largeTitle.bold() }
    public var title: Font { .title3 }
    public var headline: Font { .headline }
    public var body: Font { .body }
    public var callout: Font { .callout }
    public var footnote: Font { .footnote }
    public var caption: Font { .caption }
    public var code: Font { .callout.monospaced() }
}
#endif

extension Font {
    public static var mino: MinoFonts { MinoFonts() }
}
