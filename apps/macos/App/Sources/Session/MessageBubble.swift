import AppKit
import DesignSystem
import MinoCore
import SwiftUI

struct UndoTarget {
    let turn: UInt64
    let model: SessionModel
}

struct MessageBubble: View {
    let text: String
    let attachments: [Attachment]
    let host: String
    var isWaiting = false
    var undo: UndoTarget?
    @State private var hover = HoverState()

    var body: some View {
        BubbleLayout(fraction: Self.fraction) {
            VStack(alignment: .trailing, spacing: Space.small) {
                if !attachments.isEmpty {
                    HStack(spacing: Space.small) {
                        ForEach(attachments, id: \.id) { attachment in
                            AttachmentThumb(file: DraftFile(attachment: attachment, host: host))
                        }
                    }
                }
                if !text.isEmpty {
                    ProseView(text: MessageText.attributed(text), isTight: true)
                        .padding(.horizontal, Space.medium + 2)
                        .padding(.vertical, Space.small)
                        .background(.mino.muted, in: .rect(cornerRadius: Radius.extraLarge))
                        .opacity(isWaiting ? Self.waitingOpacity : 1)
                }
            }
            .onHover { hover.isOverContent = $0 }
            .overlay(alignment: .bottomTrailing) {
                actions
            }
            .contextMenu {
                if !text.isEmpty {
                    Button(.copyMessage) {
                        Clipboard.copy(text)
                    }
                }
                if let undo {
                    UndoItems(undo: undo)
                }
            }
        }
        .padding(.bottom, Space.small + 2)
    }

    private var actions: some View {
        HStack(spacing: 2) {
            if let undo {
                UndoButton(undo: undo)
            }
            if !text.isEmpty {
                CopyButton(text: text)
            }
        }
        .offset(y: CopyButton.defaultSide + 2)
        .opacity(hover.isShown && !isWaiting ? 1 : 0)
        .onHover { hover.isOverActions = $0 }
    }

    private static let fraction = 0.8
    private static let waitingOpacity = 0.55
}

struct BubbleLayout: SwiftUI.Layout {
    let fraction: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout Void) -> CGSize {
        let width = proposal.width ?? .infinity
        let limit = width.isFinite ? width * fraction : nil
        let child =
            subviews.first?.sizeThatFits(ProposedViewSize(width: limit, height: nil)) ?? .zero
        return CGSize(width: width.isFinite ? width : child.width, height: child.height)
    }

    func placeSubviews(
        in bounds: CGRect,
        proposal: ProposedViewSize,
        subviews: Subviews,
        cache: inout Void,
    ) {
        guard let child = subviews.first else { return }
        let size = child.sizeThatFits(
            ProposedViewSize(width: bounds.width * fraction, height: nil)
        )
        child.place(
            at: CGPoint(x: bounds.maxX - size.width, y: bounds.minY),
            proposal: ProposedViewSize(size),
        )
    }
}

struct UndoButton: View {
    let undo: UndoTarget

    var body: some View {
        let files = undo.model.undoFiles(for: undo.turn)
        if files == 0 {
            IconButton(
                symbol: "arrow.uturn.backward",
                label: .undoFromHere,
                side: CopyButton.defaultSide,
            ) {
                undo.model.undo(undo.turn, scope: .messages)
            }
        } else {
            MenuTrigger(
                id: "undo-\(undo.turn)",
                placement: .belowTrailing,
                contour: .circle,
                help: .undoFromHere,
            ) { isOpen in
                Image(systemName: "arrow.uturn.backward")
                    .font(.system(size: CopyButton.defaultSide / 2))
                    .foregroundStyle(isOpen ? Color.mino.foreground : .mino.mutedForeground)
                    .frame(width: CopyButton.defaultSide, height: CopyButton.defaultSide)
            } content: {
                VStack(alignment: .leading, spacing: 1) {
                    MenuItemButton(.undoEverything, note: String(localized: .fileCount(files))) {
                        undo.model.undo(undo.turn, scope: .everything)
                    }
                    MenuItemButton(.undoMessages) {
                        undo.model.undo(undo.turn, scope: .messages)
                    }
                }
                .frame(width: Self.menuWidth)
            }
        }
    }

    private static let menuWidth: CGFloat = 224
}

struct UndoItems: View {
    let undo: UndoTarget

    var body: some View {
        let files = undo.model.undoFiles(for: undo.turn)
        if files == 0 {
            Button(.undoFromHere) {
                undo.model.undo(undo.turn, scope: .messages)
            }
        } else {
            Button {
                undo.model.undo(undo.turn, scope: .everything)
            } label: {
                Text(.undoEverything)
                Text(.fileCount(files))
            }
            Button(.undoMessages) {
                undo.model.undo(undo.turn, scope: .messages)
            }
        }
    }
}

enum MessageText {
    static func attributed(_ text: String) -> NSAttributedString {
        let result = NSMutableAttributedString()
        let source = text as NSString
        var cursor = 0
        for match in mention.matches(in: text, range: NSRange(location: 0, length: source.length)) {
            result.append(
                plain(
                    source.substring(
                        with: NSRange(location: cursor, length: match.range.location - cursor)
                    )
                )
            )
            let path = String(source.substring(with: match.range).dropFirst())
            result.append(chip(path))
            cursor = match.range.location + match.range.length
        }
        result.append(plain(source.substring(from: cursor)))
        return result
    }

    static func plain(_ text: String) -> NSAttributedString {
        NSAttributedString(string: text, attributes: attributes(weight: .regular))
    }

    private static func chip(_ path: String) -> NSAttributedString {
        let chip = NSMutableAttributedString()
        let configuration =
            NSImage.SymbolConfiguration(pointSize: TypeScale.caption, weight: .regular)
            .applying(NSImage.SymbolConfiguration(paletteColors: [ProseStyle.primary]))
        let attachment = NSTextAttachment()
        attachment.image = NSImage(systemSymbolName: "doc", accessibilityDescription: nil)?
            .withSymbolConfiguration(configuration)
        chip.append(NSAttributedString(attachment: attachment))
        chip.append(
            NSAttributedString(
                string: " " + FilePath.name(path),
                attributes: attributes(weight: .medium),
            )
        )
        chip.addAttribute(.toolTip, value: path, range: NSRange(location: 0, length: chip.length))
        return chip
    }

    private static func attributes(weight: Typeface.Weight) -> [NSAttributedString.Key: Any] {
        let font = Typeface.sans(TypeScale.body, weight: weight)
        return [
            .font: font,
            .foregroundColor: ProseStyle.foreground,
            .baselineOffset: ProseStyle.lift(for: font, lineHeight: TypeScale.readingLine),
            .paragraphStyle: ProseStyle.paragraph(first: 0, rest: 0, before: 0),
        ]
    }

    private static let mention: NSRegularExpression = {
        do {
            return try NSRegularExpression(pattern: #"(?<=^|\s)@(?=\S*[./])[^\s@]*[\w/-]"#)
        } catch {
            fatalError("the mention pattern is valid: \(error)")
        }
    }()
}
