import Foundation

@Observable
final class TerminalKeys {
    var isControlOn = false
    @ObservationIgnored var press: ((TerminalKey) -> Void)?
}

enum TerminalKey: CaseIterable, Identifiable {
    case escape
    case tab
    case control
    case up
    case down
    case left
    case right

    var id: Self {
        self
    }

    var cap: KeyCap {
        switch self {
        case .escape:
            .text("esc")
        case .tab:
            .text("tab")
        case .control:
            .text("ctrl")
        case .up:
            .symbol("arrow.up")
        case .down:
            .symbol("arrow.down")
        case .left:
            .symbol("arrow.left")
        case .right:
            .symbol("arrow.right")
        }
    }

    var name: LocalizedStringResource {
        switch self {
        case .escape:
            .keyEscape
        case .tab:
            .keyTab
        case .control:
            .keyControl
        case .up:
            .keyUp
        case .down:
            .keyDown
        case .left:
            .keyLeft
        case .right:
            .keyRight
        }
    }
}

enum KeyCap {
    case text(String)
    case symbol(String)
}
