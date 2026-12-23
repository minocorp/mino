import DesignSystem
import MinoCore
import SwiftUI
import UIKit

struct MessageBubble: View {
    let draft: Draft
    var isMuted = false

    var body: some View {
        VStack(alignment: .trailing, spacing: Space.extraSmall) {
            ForEach(draft.attachments, id: \.id) { attachment in
                Label {
                    Text(verbatim: attachment.name)
                } icon: {
                    Image(systemName: attachment.mediaType.hasPrefix("image/") ? "photo" : "doc")
                }
                .font(.mino.footnote)
                .foregroundStyle(.mino.mutedForeground)
            }
            if !draft.text.isEmpty {
                Text(verbatim: draft.text)
                    .font(.mino.body)
                    .lineSpacing(ReadingLine.compact)
                    .padding(.horizontal, Space.large)
                    .padding(.vertical, Space.medium)
                    .background(.mino.secondary, in: .rect(cornerRadius: Radius.extraLarge))
                    .contentShape(
                        .contextMenuPreview,
                        .rect(cornerRadius: Radius.extraLarge),
                    )
            }
        }
        .opacity(isMuted ? Self.mutedOpacity : 1)
        .frame(maxWidth: .infinity, alignment: .trailing)
        .padding(.leading, Space.section)
    }

    private static let mutedOpacity = 0.55
}

struct SentBubble: View {
    let draft: Draft
    let changedFiles: Int
    let undo: ((UndoScope) -> Void)?
    @State private var isUndoing = false

    var body: some View {
        MessageBubble(draft: draft)
            .contextMenu {
                Button(.messageCopy, systemImage: "doc.on.doc") {
                    UIPasteboard.general.string = draft.text
                }
                if undo != nil {
                    Button(.messageUndo, systemImage: "arrow.uturn.backward") {
                        isUndoing = true
                    }
                }
            }
            .confirmationDialog(
                Text(.messageUndoTitle),
                isPresented: $isUndoing,
                titleVisibility: .visible,
            ) {
                if changedFiles > 0 {
                    Button(.messageUndoEverything(changedFiles), role: .destructive) {
                        undo?(.everything)
                    }
                    .accessibilityIdentifier(AccessibilityID.messageUndoEverything)
                }
                Button(.messageUndoMessages, role: changedFiles > 0 ? nil : .destructive) {
                    undo?(.messages)
                }
                .accessibilityIdentifier(AccessibilityID.messageUndoMessages)
            } message: {
                Text(.messageUndoDetail)
            }
    }
}

struct WaitingBubble: View {
    let draft: Draft

    var body: some View {
        VStack(alignment: .trailing, spacing: Space.extraSmall) {
            MessageBubble(draft: draft, isMuted: true)
            Text(.messageWaiting)
                .font(.mino.footnote)
                .foregroundStyle(.mino.mutedForeground)
        }
    }
}

struct UnsentBubble: View {
    let message: UnsentMessage
    let model: SessionModel

    var body: some View {
        VStack(alignment: .trailing, spacing: 0) {
            MessageBubble(draft: message.message.draft, isMuted: true)
            if let failure = message.failure {
                Text(verbatim: failure.unsentMessage)
                    .font(.mino.footnote)
                    .foregroundStyle(.mino.destructive)
                    .multilineTextAlignment(.trailing)
                    .padding(.top, Space.extraSmall)
                HStack(spacing: Space.large) {
                    Button(.messageDiscard) {
                        model.discard(message)
                    }
                    .foregroundStyle(.mino.mutedForeground)
                    .accessibilityIdentifier(AccessibilityID.messageDiscard)
                    Button(.messageResend) {
                        Task {
                            await model.resend(message)
                        }
                    }
                    .accessibilityIdentifier(AccessibilityID.messageResend)
                }
                .font(.mino.footnoteMedium)
                .buttonStyle(.plain)
                .frame(minHeight: TouchTarget.minimum)
            }
        }
    }
}

#Preview {
    SentBubble(draft: Draft(text: "Fix the redirect", attachments: []), changedFiles: 2) { _ in }
}
