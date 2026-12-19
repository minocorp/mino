import AppKit
import CoreText
import DesignSystem

enum Typeface {
    enum Weight {
        case regular
        case medium
        case semibold
        case bold

        var postScriptName: String {
            switch self {
            case .regular:
                "Pretendard-Regular"
            case .medium:
                "Pretendard-Medium"
            case .semibold:
                "Pretendard-SemiBold"
            case .bold:
                "Pretendard-Bold"
            }
        }

        var system: NSFont.Weight {
            switch self {
            case .regular:
                .regular
            case .medium:
                .medium
            case .semibold:
                .semibold
            case .bold:
                .bold
            }
        }
    }

    static func register() {
        let fonts = Bundle.main.urls(forResourcesWithExtension: "otf", subdirectory: nil) ?? []
        for font in fonts {
            CTFontManagerRegisterFontsForURL(font as CFURL, .process, nil)
        }
    }

    static func sans(_ size: CGFloat, weight: Weight = .regular) -> NSFont {
        NSFont(name: weight.postScriptName, size: size)
            ?? .systemFont(ofSize: size, weight: weight.system)
    }

    static func lineHeight(_ size: CGFloat) -> CGFloat {
        NSLayoutManager().defaultLineHeight(for: sans(size))
    }

    static func mono(_ size: CGFloat, weight: NSFont.Weight = .regular) -> NSFont {
        .monospacedSystemFont(ofSize: size, weight: weight)
    }
}
