import AppKit
import DesignSystem
import SwiftUI

struct DetailLines: View {
    let lines: [String]

    var body: some View {
        DetailText(text: Self.attributed(lines))
            .background(.mino.card, in: .rect(cornerRadius: Radius.large))
            .overlay {
                RoundedRectangle(cornerRadius: Radius.large)
                    .strokeBorder(.mino.border)
            }
            .padding(.top, Space.small)
            .padding(.bottom, 2)
    }

    static func attributed(_ lines: [String]) -> NSAttributedString {
        let text = NSMutableAttributedString()
        let font = Typeface.mono(TypeScale.code)
        let style = NSMutableParagraphStyle()
        style.minimumLineHeight = TypeScale.codeLine
        style.maximumLineHeight = TypeScale.codeLine
        let lift = ProseStyle.lift(for: font, lineHeight: TypeScale.codeLine)
        for (index, line) in lines.enumerated() {
            let shown = index < lines.count - 1 ? line + "\n" : line
            text.append(
                NSAttributedString(
                    string: shown,
                    attributes: [
                        .font: font,
                        .foregroundColor: tone(of: line),
                        .paragraphStyle: style,
                        .baselineOffset: lift,
                    ],
                )
            )
        }
        return text
    }

    private static func tone(of line: String) -> NSColor {
        let tones: [Character: MinoColorToken] = [
            "+": .success, "-": .destructive, "$": .foreground,
        ]
        return (line.first.flatMap { tones[$0] } ?? .mutedForeground).nsColor
    }
}

private struct DetailText: NSViewRepresentable {
    let text: NSAttributedString

    func makeNSView(context: Context) -> NSScrollView {
        let scroll = NSScrollView()
        scroll.drawsBackground = false
        scroll.hasVerticalScroller = true
        scroll.hasHorizontalScroller = true
        scroll.autohidesScrollers = true
        scroll.scrollerStyle = .overlay
        let view = NSTextView()
        view.isEditable = false
        view.isSelectable = true
        view.drawsBackground = false
        view.textContainerInset = NSSize(width: Space.medium, height: Space.small)
        view.isHorizontallyResizable = true
        view.isVerticallyResizable = true
        view.maxSize = NSSize(
            width: CGFloat.greatestFiniteMagnitude,
            height: CGFloat.greatestFiniteMagnitude,
        )
        view.textContainer?.widthTracksTextView = false
        view.textContainer?.containerSize = NSSize(
            width: CGFloat.greatestFiniteMagnitude,
            height: CGFloat.greatestFiniteMagnitude,
        )
        view.textContainer?.lineFragmentPadding = 0
        scroll.documentView = view
        return scroll
    }

    func updateNSView(_ scroll: NSScrollView, context: Context) {
        guard let view = scroll.documentView as? NSTextView else { return }
        if view.textStorage?.isEqual(to: text) != true {
            view.textStorage?.setAttributedString(text)
        }
    }

    func sizeThatFits(
        _ proposal: ProposedViewSize,
        nsView: NSScrollView,
        context: Context,
    ) -> CGSize? {
        guard let view = nsView.documentView as? NSTextView,
            let layout = view.layoutManager,
            let container = view.textContainer
        else { return nil }
        layout.ensureLayout(for: container)
        let height = layout.usedRect(for: container).height + Space.small * 2
        return CGSize(width: proposal.width ?? 0, height: min(ceil(height), Self.maxHeight))
    }

    private static let maxHeight: CGFloat = 320
}
