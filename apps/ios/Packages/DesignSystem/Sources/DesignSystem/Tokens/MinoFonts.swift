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
    public var largeTitle: Font { sans(.semibold, size: 28, relativeTo: .title) }
    public var title: Font { sans(.semibold, size: 22, relativeTo: .title2) }
    public var subtitle: Font { sans(.semibold, size: 19, relativeTo: .title3) }
    public var headline: Font { sans(.semibold, size: 17, relativeTo: .headline) }
    public var body: Font { sans(.regular, size: 17, relativeTo: .body) }
    public var bodyMedium: Font { sans(.medium, size: 17, relativeTo: .body) }
    public var callout: Font { sans(.regular, size: 15, relativeTo: .callout) }
    public var calloutMedium: Font { sans(.medium, size: 15, relativeTo: .callout) }
    public var footnote: Font { sans(.regular, size: 13, relativeTo: .footnote) }
    public var footnoteMedium: Font { sans(.medium, size: 13, relativeTo: .footnote) }
    public var code: Font { .system(.footnote, design: .monospaced) }

    private func sans(
        _ weight: SansWeight,
        size: CGFloat,
        relativeTo style: Font.TextStyle,
    ) -> Font {
        .custom(weight.rawValue, size: size, relativeTo: style)
    }
}

nonisolated private enum SansWeight: String {
    case regular = "Pretendard-Regular"
    case medium = "Pretendard-Medium"
    case semibold = "Pretendard-SemiBold"
}
#endif

extension Font {
    public static var mino: MinoFonts { MinoFonts() }
}
