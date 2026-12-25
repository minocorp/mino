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
    let previewUndo: (() async -> UndoPreview?)?
    let undo: ((UndoScope) -> Void)?
    @State private var isUndoing = false
    @State private var isLoadingPreview = false
    @State private var preview: UndoPreview?

    var body: some View {
        MessageBubble(draft: draft)
            .contextMenu {
                Button(.messageCopy, systemImage: "doc.on.doc") {
                    UIPasteboard.general.string = draft.text
                }
                if undo != nil {
                    Button(.messageUndo, systemImage: "arrow.uturn.backward") {
                        openUndo()
                    }
                    .disabled(isLoadingPreview)
                }
            }
            .confirmationDialog(
                Text(.messageUndoTitle),
                isPresented: $isUndoing,
                titleVisibility: .visible,
            ) {
                if restoredCount > 0 {
                    Button(.messageUndoEverything(restoredCount), role: .destructive) {
                        undo?(.everything)
                    }
                    .accessibilityIdentifier(AccessibilityID.messageUndoEverything)
                }
                Button(.messageUndoMessages, role: restoredCount > 0 ? nil : .destructive) {
                    undo?(.messages)
                }
                .accessibilityIdentifier(AccessibilityID.messageUndoMessages)
            } message: {
                Text(detailMessage)
            }
    }

    private var restoredCount: Int {
        preview?.restored.count ?? changedFiles
    }

    private var detailMessage: LocalizedStringResource {
        let keptCount = preview?.kept.count ?? 0
        if let summary = restoredSummary, keptCount > 0 {
            return .messageUndoDetailRestoredAndKept(summary, keptCount)
        }
        if keptCount > 0 {
            return .messageUndoDetailKept(keptCount)
        }
        if let summary = restoredSummary {
            return .messageUndoDetailRestored(summary)
        }
        return .messageUndoDetail
    }

    private var restoredSummary: String? {
        guard let restored = preview?.restored, !restored.isEmpty else { return nil }
        let names = restored.prefix(Self.shownFileLimit).map(FilePath.name)
        let extra = restored.count - names.count
        if extra > 0 {
            return (names + ["+\(extra)"]).joined(separator: ", ")
        }
        return names.joined(separator: ", ")
    }

    private func openUndo() {
        guard !isLoadingPreview else { return }
        guard let previewUndo else {
            preview = nil
            isUndoing = true
            return
        }
        isLoadingPreview = true
        Task {
            preview = await previewUndo()
            isLoadingPreview = false
            isUndoing = true
        }
    }

    private static let shownFileLimit = 3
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
    SentBubble(
        draft: Draft(text: "Fix the redirect", attachments: []),
        changedFiles: 2,
        previewUndo: nil,
    ) { _ in }
}
