import AppKit
import DesignSystem
import SwiftUI

enum SuggestionKey {
    case up
    case down
    case tab
    case enter
    case escape
}

enum ComposerDrop {
    case urls([URL])
    case image(Data)

    static func pasted(from board: NSPasteboard) -> Self? {
        let urls = Self.fileURLs(in: board)
        if !urls.isEmpty {
            return .urls(urls)
        }
        guard board.string(forType: .string) == nil,
            let image = NSImage(pasteboard: board),
            let tiff = image.tiffRepresentation,
            let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:])
        else { return nil }
        return .image(png)
    }

    static func fileURLs(in board: NSPasteboard) -> [URL] {
        let options: [NSPasteboard.ReadingOptionKey: Any] = [.urlReadingFileURLsOnly: true]
        return board.readObjects(forClasses: [NSURL.self], options: options) as? [URL] ?? []
    }
}

struct ComposerKeys {
    var focus: (Bool) -> Void
    var submit: () -> Void
    var suggestion: (SuggestionKey) -> Bool
    var digit: ((Int) -> Bool)?
    var files: ((ComposerDrop) -> Void)?
}

final class ComposerTextView: NSTextView {
    var keys: ComposerKeys?
    var placeholder = "" {
        didSet {
            if placeholder != oldValue {
                needsDisplay = true
            }
        }
    }

    override var textContainerOrigin: NSPoint {
        NSPoint(x: ComposerMetrics.side, y: ComposerMetrics.top)
    }

    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        guard string.isEmpty, !hasMarkedText() else { return }
        let width = bounds.width - ComposerMetrics.side * 2
        var attributes = ComposerMetrics.attributes
        attributes[.foregroundColor] = MinoColorToken.mutedForeground.nsColor
        NSAttributedString(string: placeholder, attributes: attributes)
            .draw(
                in: NSRect(
                    origin: textContainerOrigin,
                    size: NSSize(width: width, height: TypeScale.readingLine),
                )
            )
    }

    override func becomeFirstResponder() -> Bool {
        let became = super.becomeFirstResponder()
        if became {
            keys?.focus(true)
        }
        return became
    }

    override func resignFirstResponder() -> Bool {
        let resigned = super.resignFirstResponder()
        if resigned {
            keys?.focus(false)
        }
        return resigned
    }

    override func keyDown(with event: NSEvent) {
        if event.modifierFlags.contains(.option), let digit = ComposerMetrics.digit(of: event),
            keys?.digit?(digit) == true
        {
            return
        }
        super.keyDown(with: event)
    }

    override func paste(_ sender: Any?) {
        if let files = keys?.files, let drop = ComposerDrop.pasted(from: .general) {
            files(drop)
            return
        }
        super.paste(sender)
    }

    override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation {
        accepts(sender) ? .copy : super.draggingEntered(sender)
    }

    override func draggingUpdated(_ sender: NSDraggingInfo) -> NSDragOperation {
        accepts(sender) ? .copy : super.draggingUpdated(sender)
    }

    override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
        let urls = ComposerDrop.fileURLs(in: sender.draggingPasteboard)
        guard let files = keys?.files, !urls.isEmpty else {
            return super.performDragOperation(sender)
        }
        files(.urls(urls))
        return true
    }

    private func accepts(_ sender: NSDraggingInfo) -> Bool {
        keys?.files != nil && !ComposerDrop.fileURLs(in: sender.draggingPasteboard).isEmpty
    }
}

enum ComposerMetrics {
    static let side: CGFloat = 16
    static let top: CGFloat = 12
    static let bottom: CGFloat = 4
    static let minimum: CGFloat = 64
    static let maximum: CGFloat = 240

    static var attributes: [NSAttributedString.Key: Any] {
        let font = Typeface.sans(TypeScale.body)
        let style = NSMutableParagraphStyle()
        style.minimumLineHeight = TypeScale.readingLine
        style.maximumLineHeight = TypeScale.readingLine
        return [
            .font: font,
            .foregroundColor: MinoColorToken.foreground.nsColor,
            .paragraphStyle: style,
            .baselineOffset: ProseStyle.lift(for: font, lineHeight: TypeScale.readingLine),
        ]
    }

    static func digit(of event: NSEvent) -> Int? {
        digits[event.keyCode]
    }

    private static let digits: [UInt16: Int] = [
        18: 1, 19: 2, 20: 3, 21: 4, 23: 5, 22: 6, 26: 7, 28: 8, 25: 9,
    ]
}
