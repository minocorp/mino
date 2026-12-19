#if os(macOS)
import AppKit

extension MinoColorToken {
    public var nsColor: NSColor {
        NSColor(named: rawValue, bundle: .module) ?? .labelColor
    }
}
#endif
