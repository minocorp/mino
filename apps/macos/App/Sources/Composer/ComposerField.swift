import AppKit
import DesignSystem
import SwiftUI

struct ComposerField: NSViewRepresentable {
    let text: String
    let placeholder: String
    let selection: ComposerSelection
    let focusToken: Int
    let change: (String, Int) -> Void
    let move: (Int) -> Void
    let keys: ComposerKeys

    func makeCoordinator() -> ComposerCoordinator {
        ComposerCoordinator(field: self)
    }

    func makeNSView(context: Context) -> NSScrollView {
        let scroll = NSScrollView()
        scroll.drawsBackground = false
        scroll.hasVerticalScroller = true
        scroll.autohidesScrollers = true
        scroll.scrollerStyle = .overlay
        let view = Self.textView()
        view.delegate = context.coordinator
        scroll.documentView = view
        context.coordinator.watchKeys(of: view)
        return scroll
    }

    func updateNSView(_ scroll: NSScrollView, context: Context) {
        guard let view = scroll.documentView as? ComposerTextView else { return }
        let coordinator = context.coordinator
        coordinator.field = self
        view.keys = keys
        view.placeholder = placeholder
        if view.string != text, !view.hasMarkedText() {
            view.string = text
            view.needsDisplay = true
        }
        if coordinator.selectionToken != selection.token {
            coordinator.selectionToken = selection.token
            let length = (view.string as NSString).length
            view.setSelectedRange(NSRange(location: min(selection.caret, length), length: 0))
        }
        if coordinator.focusToken != focusToken {
            coordinator.focusToken = focusToken
            view.window?.makeFirstResponder(view)
        }
    }

    static func dismantleNSView(_ scroll: NSScrollView, coordinator: ComposerCoordinator) {
        coordinator.stopWatching()
    }

    func sizeThatFits(
        _ proposal: ProposedViewSize,
        nsView: NSScrollView,
        context: Context,
    ) -> CGSize? {
        let width = proposal.width ?? ComposerMetrics.maximum
        let inner = max(0, width - ComposerMetrics.side * 2)
        let shown = NSAttributedString(string: text, attributes: ComposerMetrics.attributes)
        let measured = context.coordinator.measure.size(of: shown, width: inner)
        let used = max(measured.height, TypeScale.readingLine)
        let height = used + ComposerMetrics.top + ComposerMetrics.bottom
        return CGSize(
            width: width,
            height: min(max(ceil(height), ComposerMetrics.minimum), ComposerMetrics.maximum),
        )
    }

    private static func textView() -> ComposerTextView {
        let storage = NSTextStorage()
        let layout = NSLayoutManager()
        let container = NSTextContainer(
            size: NSSize(width: 0, height: CGFloat.greatestFiniteMagnitude)
        )
        container.widthTracksTextView = true
        container.lineFragmentPadding = 0
        layout.addTextContainer(container)
        storage.addLayoutManager(layout)
        let view = ComposerTextView(frame: .zero, textContainer: container)
        view.isRichText = false
        view.importsGraphics = false
        view.allowsUndo = true
        view.drawsBackground = false
        view.isVerticallyResizable = true
        view.isHorizontallyResizable = false
        view.autoresizingMask = [.width]
        view.textContainerInset = NSSize(
            width: ComposerMetrics.side,
            height: (ComposerMetrics.top + ComposerMetrics.bottom) / 2,
        )
        view.isAutomaticQuoteSubstitutionEnabled = false
        view.isAutomaticDashSubstitutionEnabled = false
        view.isAutomaticTextReplacementEnabled = false
        view.typingAttributes = ComposerMetrics.attributes
        view.insertionPointColor = MinoColorToken.foreground.nsColor
        view.font = Typeface.sans(TypeScale.body)
        return view
    }
}

struct ComposerSelection: Equatable {
    var caret = 0
    var token = 0
}

final class ComposerCoordinator: NSObject, NSTextViewDelegate {
    var field: ComposerField
    let measure = TextMeasure()
    var selectionToken = 0
    var focusToken = 0
    private var monitor: Any?

    init(field: ComposerField) {
        self.field = field
    }

    func textDidChange(_ notification: Notification) {
        guard let view = notification.object as? NSTextView else { return }
        field.change(view.string, view.selectedRange().location)
    }

    func textViewDidChangeSelection(_ notification: Notification) {
        guard let view = notification.object as? NSTextView else { return }
        field.move(view.selectedRange().location)
    }

    func textView(_ textView: NSTextView, doCommandBy selector: Selector) -> Bool {
        let keys = field.keys
        if selector == #selector(NSResponder.insertNewline(_:)) {
            if keys.suggestion(.enter) {
                return true
            }
            if NSApp.currentEvent?.modifierFlags.contains(.shift) == true {
                textView.insertNewlineIgnoringFieldEditor(nil)
                return true
            }
            keys.submit()
            return true
        }
        let moves: [Selector: SuggestionKey] = [
            #selector(NSResponder.moveUp(_:)): .up,
            #selector(NSResponder.moveDown(_:)): .down,
            #selector(NSResponder.insertTab(_:)): .tab,
            #selector(NSResponder.cancelOperation(_:)): .escape,
        ]
        guard let move = moves[selector] else { return false }
        return keys.suggestion(move)
    }

    func watchKeys(of view: ComposerTextView) {
        let watch: (NSEvent) -> NSEvent? = { [weak self, weak view] event in
            guard let self, let view else { return event }
            return self.route(event, to: view)
        }
        monitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown, handler: watch)
    }

    func stopWatching() {
        if let monitor {
            NSEvent.removeMonitor(monitor)
        }
        monitor = nil
    }

    private func route(_ event: NSEvent, to view: ComposerTextView) -> NSEvent? {
        guard let window = view.window, event.window === window, window.attachedSheet == nil else {
            return event
        }
        if let responder = window.firstResponder, Self.takesTyping(responder) {
            return event
        }
        let modifiers = event.modifierFlags.intersection([.command, .control, .option])
        guard modifiers.isEmpty, let typed = event.characters, typed.count == 1, typed != " " else {
            return event
        }
        if let digit = ComposerMetrics.digit(of: event), let pick = field.keys.digit, pick(digit) {
            return nil
        }
        guard Self.isPrintable(typed) else { return event }
        window.makeFirstResponder(view)
        return event
    }

    private static func takesTyping(_ responder: NSResponder) -> Bool {
        if let text = responder as? NSTextView {
            return text.isEditable
        }
        return responder is NSTextInputClient
    }

    private static func isPrintable(_ typed: String) -> Bool {
        typed.unicodeScalars.allSatisfy { scalar in
            !CharacterSet.controlCharacters.contains(scalar) && !(privateUse ~= scalar.value)
        }
    }

    private static let privateUse: ClosedRange<UInt32> = 0xF700...0xF8FF
}
