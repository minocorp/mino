import DesignSystem
import SwiftTerm
import SwiftUI
import UIKit

enum TerminalTheme {
    static func apply(to view: TerminalView) {
        paint(view)
        let repaint: (TerminalView, UITraitCollection) -> Void = { view, _ in paint(view) }
        view.registerForTraitChanges([UITraitUserInterfaceStyle.self], handler: repaint)
    }

    private static func paint(_ view: TerminalView) {
        let traits = view.traitCollection
        view.installColors(palette.map { terminalColor($0, in: traits) })
        view.nativeForegroundColor = resolved(.foreground, in: traits)
        view.nativeBackgroundColor = resolved(.background, in: traits)
        view.caretColor = resolved(.foreground, in: traits)
        view.selectedTextBackgroundColor = resolved(.signal, in: traits)
            .withAlphaComponent(selectionAlpha)
    }

    private static func resolved(_ token: MinoColorToken, in traits: UITraitCollection) -> UIColor {
        UIColor(token.color).resolvedColor(with: traits)
    }

    private static func terminalColor(
        _ token: MinoColorToken,
        in traits: UITraitCollection,
    ) -> SwiftTerm.Color {
        var red: CGFloat = 0
        var green: CGFloat = 0
        var blue: CGFloat = 0
        resolved(token, in: traits).getRed(&red, green: &green, blue: &blue, alpha: nil)
        return SwiftTerm.Color(red: channel(red), green: channel(green), blue: channel(blue))
    }

    private static func channel(_ value: CGFloat) -> UInt16 {
        UInt16(clamping: Int((min(max(value, 0), 1) * CGFloat(UInt16.max)).rounded()))
    }

    private static let palette: [MinoColorToken] = [
        .mutedForeground, .destructive, .success, .warning,
        .signal, .syntaxKeyword, .info, .foreground,
        .mutedForeground, .destructive, .success, .warning,
        .signal, .syntaxKeyword, .info, .foreground,
    ]
    private static let selectionAlpha = 0.28
}
