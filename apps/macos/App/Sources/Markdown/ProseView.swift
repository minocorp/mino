import AppKit
import DesignSystem
import SwiftUI

struct ProseView: NSViewRepresentable {
    let text: NSAttributedString
    var isTight = false

    func makeNSView(context: Context) -> ProseTextView {
        ProseTextView()
    }

    func updateNSView(_ view: ProseTextView, context: Context) {
        view.show(text)
    }

    func sizeThatFits(
        _ proposal: ProposedViewSize,
        nsView: ProseTextView,
        context: Context,
    ) -> CGSize? {
        nsView.show(text)
        guard let width = proposal.width, width.isFinite else {
            return nsView.measure.size(of: text, width: Self.unbounded)
        }
        let size = nsView.measure.size(of: text, width: width)
        return CGSize(width: isTight ? min(width, size.width) : width, height: size.height)
    }

    private static let unbounded: CGFloat = 10_000
}

final class ProseTextView: NSTextView {
    let measure = TextMeasure()
    private var shown: NSAttributedString?

    init() {
        let storage = NSTextStorage()
        let layout = ProseLayout()
        let container = NSTextContainer(
            size: NSSize(width: 0, height: CGFloat.greatestFiniteMagnitude)
        )
        container.widthTracksTextView = true
        container.lineFragmentPadding = 0
        layout.addTextContainer(container)
        storage.addLayoutManager(layout)
        super.init(frame: .zero, textContainer: container)
        isEditable = false
        isSelectable = true
        isRichText = true
        drawsBackground = false
        textContainerInset = .zero
        isVerticallyResizable = false
        isHorizontallyResizable = false
        linkTextAttributes = [
            .underlineStyle: NSUnderlineStyle.single.rawValue,
            .underlineColor: ProseStyle.muted.withAlphaComponent(Self.underlineAlpha),
            .cursor: NSCursor.pointingHand,
        ]
    }

    override init(frame frameRect: NSRect, textContainer container: NSTextContainer?) {
        super.init(frame: frameRect, textContainer: container)
    }

    required init?(coder: NSCoder) {
        nil
    }

    func show(_ text: NSAttributedString) {
        guard shown !== text else { return }
        shown = text
        textStorage?.setAttributedString(text)
    }

    override func setFrameSize(_ newSize: NSSize) {
        super.setFrameSize(newSize)
        textContainer?.size = NSSize(width: newSize.width, height: CGFloat.greatestFiniteMagnitude)
    }

    private static let underlineAlpha = 0.5
}

nonisolated final class ProseLayout: NSLayoutManager {
    override func drawBackground(forGlyphRange glyphsToShow: NSRange, at origin: NSPoint) {
        super.drawBackground(forGlyphRange: glyphsToShow, at: origin)
        guard let storage = textStorage, let container = textContainers.first else { return }
        let characters = characterRange(forGlyphRange: glyphsToShow, actualGlyphRange: nil)
        storage.enumerateAttribute(.proseQuote, in: characters) { value, range, _ in
            guard let bars = value as? QuoteBars else { return }
            drawBars(bars, range: range, in: container, at: origin)
        }
        storage.enumerateAttribute(.proseCode, in: characters) { value, range, _ in
            guard let fill = value as? NSColor else { return }
            drawCode(range, fill: fill, in: container, at: origin)
        }
    }

    private func drawBars(
        _ bars: QuoteBars,
        range: NSRange,
        in container: NSTextContainer,
        at origin: NSPoint,
    ) {
        let glyphs = glyphRange(forCharacterRange: range, actualCharacterRange: nil)
        var top = CGFloat.greatestFiniteMagnitude
        var bottom: CGFloat = 0
        enumerateLineFragments(forGlyphRange: glyphs) { _, used, _, _, _ in
            top = min(top, used.minY)
            bottom = max(bottom, used.maxY)
        }
        guard bottom > top else { return }
        bars.color.setFill()
        for position in bars.positions {
            NSRect(
                x: origin.x + position,
                y: origin.y + top,
                width: ProseGeometry.quoteBar,
                height: bottom - top,
            )
            .fill()
        }
    }

    private func drawCode(
        _ range: NSRange,
        fill: NSColor,
        in container: NSTextContainer,
        at origin: NSPoint,
    ) {
        guard let storage = textStorage,
            let font = storage.attribute(.font, at: range.location, effectiveRange: nil) as? NSFont
        else { return }
        let glyphs = glyphRange(forCharacterRange: range, actualCharacterRange: nil)
        let lift =
            storage.attribute(.baselineOffset, at: range.location, effectiveRange: nil) as? CGFloat
            ?? 0
        fill.setFill()
        enumerateLineFragments(forGlyphRange: glyphs) { line, _, _, lineGlyphs, _ in
            let piece = NSIntersectionRange(lineGlyphs, glyphs)
            guard piece.length > 0 else { return }
            let bounds = self.boundingRect(forGlyphRange: piece, in: container)
            let baseline = line.minY + self.location(forGlyphAt: piece.location).y - lift
            let top = baseline - font.ascender - ProseGeometry.codeRise
            let bottom = baseline - font.descender + ProseGeometry.codeRise
            let rect = NSRect(
                x: origin.x + bounds.minX - ProseGeometry.codePadding,
                y: origin.y + top,
                width: bounds.width + ProseGeometry.codePadding,
                height: bottom - top,
            )
            NSBezierPath(
                roundedRect: rect,
                xRadius: ProseGeometry.codeRadius,
                yRadius: ProseGeometry.codeRadius,
            )
            .fill()
        }
    }
}
