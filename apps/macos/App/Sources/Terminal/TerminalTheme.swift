import AppKit
import DesignSystem
import SwiftTerm
import SwiftUI

enum TerminalTheme {
    static func apply(_ scheme: ColorScheme, to view: TerminalView) {
        let appearance = NSAppearance(named: scheme == .dark ? .darkAqua : .aqua)
        let resolve = {
            view.installColors(palette.map(color))
            view.nativeForegroundColor = resolved(.foreground)
            view.nativeBackgroundColor = resolved(.background)
            view.caretColor = resolved(.foreground)
            view.selectedTextBackgroundColor = resolved(.primary)
                .withAlphaComponent(Self.selectionAlpha)
        }
        if let appearance {
            appearance.performAsCurrentDrawingAppearance(resolve)
        } else {
            resolve()
        }
    }

    private static func resolved(_ token: MinoColorToken) -> NSColor {
        token.nsColor.usingColorSpace(.sRGB) ?? token.nsColor
    }

    private static func color(_ token: MinoColorToken) -> SwiftTerm.Color {
        let color = resolved(token)
        return SwiftTerm.Color(
            red: channel(color.redComponent),
            green: channel(color.greenComponent),
            blue: channel(color.blueComponent),
        )
    }

    private static func channel(_ value: CGFloat) -> UInt16 {
        UInt16(clamping: Int((min(max(value, 0), 1) * CGFloat(UInt16.max)).rounded()))
    }

    private static let palette: [MinoColorToken] = [
        .foreground, .destructive, .success, .warning, .info, .primary, .chart2, .foreground,
        .mutedForeground, .destructive, .success, .warning, .info, .primary, .chart2, .foreground,
    ]
    private static let selectionAlpha = 0.25
}
