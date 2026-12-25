import DesignSystem
import MinoCore
import SwiftUI

enum QueuedAction {
    case send
    case edit
    case cancel
}

struct QueuedLine: View {
    let message: QueuedMessage
    let isHeld: Bool
    let act: (QueuedAction) -> Void

    var body: some View {
        HStack(spacing: Space.small) {
            VStack(alignment: .leading, spacing: ReadingLine.compact) {
                Text(isHeld ? .queuedHeld : .deliveryLater)
                    .font(.mino.footnote)
                    .foregroundStyle(.mino.mutedForeground)
                QueuedSummary(draft: message.draft)
                    .font(.mino.callout)
                    .lineLimit(1)
            }
            Spacer(minLength: Space.small)
            Menu {
                Button(.queuedSend, systemImage: "arrow.up") {
                    act(.send)
                }
                Button(.queuedEdit, systemImage: "pencil") {
                    act(.edit)
                }
                Button(.queuedCancel, systemImage: "xmark", role: .destructive) {
                    act(.cancel)
                }
            } label: {
                RoundIcon(symbol: "ellipsis")
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Text(.queuedMenu))
            .accessibilityIdentifier(AccessibilityID.replyQueued)
        }
        .padding(.leading, Space.large)
        .padding(.trailing, Space.extraSmall)
        .padding(.vertical, Space.small)
    }
}

private struct QueuedSummary: View {
    let draft: Draft

    var body: some View {
        if !draft.text.isEmpty {
            Text(verbatim: draft.text)
        } else if draft.attachments.count == 1, let first = draft.attachments.first {
            Label {
                Text(verbatim: first.name)
            } icon: {
                Image(systemName: first.mediaType.hasPrefix("image/") ? "photo" : "doc")
            }
        } else if !draft.attachments.isEmpty {
            Label {
                Text(.queuedAttachments(draft.attachments.count))
            } icon: {
                Image(systemName: "paperclip")
            }
        }
    }
}

#Preview {
    QueuedLine(message: Sample.queued, isHeld: false) { _ in }
}
