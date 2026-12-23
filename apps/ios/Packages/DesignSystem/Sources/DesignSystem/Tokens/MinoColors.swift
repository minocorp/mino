import SwiftUI

public enum MinoColorToken: String, CaseIterable, Sendable {
    case background
    case foreground
    case card
    case cardForeground
    case raised
    case popover
    case popoverForeground
    case primary
    case primaryForeground
    case signal
    case signalFill
    case signalForeground
    case secondary
    case secondaryForeground
    case muted
    case mutedForeground
    case subtleForeground
    case accent
    case accentForeground
    case destructive
    case destructiveForeground
    case success
    case successForeground
    case warning
    case warningForeground
    case info
    case infoForeground
    case merged
    case border
    case input
    case ring
    case stateHover
    case stateSelected
    case stateActive
    case segment
    case scrim
    case shadow
    case highlight
    case chart1
    case chart2
    case chart3
    case chart4
    case chart5
    case syntaxKeyword
    case syntaxString
    case syntaxComment
    case syntaxConstant
    case syntaxFunction
    case syntaxType
    case syntaxTag
    case syntaxInserted
    case syntaxDeleted
    case sidebar
    case sidebarForeground
    case sidebarPrimary
    case sidebarPrimaryForeground
    case sidebarAccent
    case sidebarAccentForeground
    case sidebarBorder
    case sidebarRing

    public var color: Color {
        Color(rawValue, bundle: .module)
    }
}

public struct MinoColors: Sendable {
    public var background: Color { MinoColorToken.background.color }
    public var foreground: Color { MinoColorToken.foreground.color }
    public var card: Color { MinoColorToken.card.color }
    public var cardForeground: Color { MinoColorToken.cardForeground.color }
    public var raised: Color { MinoColorToken.raised.color }
    public var popover: Color { MinoColorToken.popover.color }
    public var popoverForeground: Color { MinoColorToken.popoverForeground.color }
    public var primary: Color { MinoColorToken.primary.color }
    public var primaryForeground: Color { MinoColorToken.primaryForeground.color }
    public var signal: Color { MinoColorToken.signal.color }
    public var signalFill: Color { MinoColorToken.signalFill.color }
    public var signalForeground: Color { MinoColorToken.signalForeground.color }
    public var secondary: Color { MinoColorToken.secondary.color }
    public var secondaryForeground: Color { MinoColorToken.secondaryForeground.color }
    public var muted: Color { MinoColorToken.muted.color }
    public var mutedForeground: Color { MinoColorToken.mutedForeground.color }
    public var subtleForeground: Color { MinoColorToken.subtleForeground.color }
    public var accent: Color { MinoColorToken.accent.color }
    public var accentForeground: Color { MinoColorToken.accentForeground.color }
    public var destructive: Color { MinoColorToken.destructive.color }
    public var destructiveForeground: Color { MinoColorToken.destructiveForeground.color }
    public var success: Color { MinoColorToken.success.color }
    public var successForeground: Color { MinoColorToken.successForeground.color }
    public var warning: Color { MinoColorToken.warning.color }
    public var warningForeground: Color { MinoColorToken.warningForeground.color }
    public var info: Color { MinoColorToken.info.color }
    public var infoForeground: Color { MinoColorToken.infoForeground.color }
    public var merged: Color { MinoColorToken.merged.color }
    public var border: Color { MinoColorToken.border.color }
    public var input: Color { MinoColorToken.input.color }
    public var ring: Color { MinoColorToken.ring.color }
    public var stateHover: Color { MinoColorToken.stateHover.color }
    public var stateSelected: Color { MinoColorToken.stateSelected.color }
    public var stateActive: Color { MinoColorToken.stateActive.color }
    public var segment: Color { MinoColorToken.segment.color }
    public var scrim: Color { MinoColorToken.scrim.color }
    public var shadow: Color { MinoColorToken.shadow.color }
    public var highlight: Color { MinoColorToken.highlight.color }
    public var chart1: Color { MinoColorToken.chart1.color }
    public var chart2: Color { MinoColorToken.chart2.color }
    public var chart3: Color { MinoColorToken.chart3.color }
    public var chart4: Color { MinoColorToken.chart4.color }
    public var chart5: Color { MinoColorToken.chart5.color }
    public var syntaxKeyword: Color { MinoColorToken.syntaxKeyword.color }
    public var syntaxString: Color { MinoColorToken.syntaxString.color }
    public var syntaxComment: Color { MinoColorToken.syntaxComment.color }
    public var syntaxConstant: Color { MinoColorToken.syntaxConstant.color }
    public var syntaxFunction: Color { MinoColorToken.syntaxFunction.color }
    public var syntaxType: Color { MinoColorToken.syntaxType.color }
    public var syntaxTag: Color { MinoColorToken.syntaxTag.color }
    public var syntaxInserted: Color { MinoColorToken.syntaxInserted.color }
    public var syntaxDeleted: Color { MinoColorToken.syntaxDeleted.color }
    public var sidebar: Color { MinoColorToken.sidebar.color }
    public var sidebarForeground: Color { MinoColorToken.sidebarForeground.color }
    public var sidebarPrimary: Color { MinoColorToken.sidebarPrimary.color }
    public var sidebarPrimaryForeground: Color { MinoColorToken.sidebarPrimaryForeground.color }
    public var sidebarAccent: Color { MinoColorToken.sidebarAccent.color }
    public var sidebarAccentForeground: Color { MinoColorToken.sidebarAccentForeground.color }
    public var sidebarBorder: Color { MinoColorToken.sidebarBorder.color }
    public var sidebarRing: Color { MinoColorToken.sidebarRing.color }
}

extension ShapeStyle where Self == Color {
    public static var mino: MinoColors { MinoColors() }
}
