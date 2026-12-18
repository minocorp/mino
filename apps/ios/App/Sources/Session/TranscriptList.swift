import DesignSystem
import MinoCore
import SwiftUI
import TranscriptUI

struct TranscriptList: View {
    let model: SessionModel

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: Space.extraLarge) {
                if model.hasEarlier {
                    EarlierButton(model: model)
                }
                ForEach(model.turns) { turn in
                    TurnView(turn: turn)
                }
            }
            .padding(.horizontal, Space.large)
            .padding(.vertical, Space.medium)
        }
        .defaultScrollAnchor(.bottom)
        .defaultScrollAnchor(.bottom, for: .sizeChanges)
        .scrollDismissesKeyboard(.interactively)
        .overlay {
            if !model.isLoaded {
                ProgressView()
            }
        }
    }
}

private struct EarlierButton: View {
    let model: SessionModel

    var body: some View {
        Button {
            Task {
                await model.loadEarlier()
            }
        } label: {
            if model.isLoadingEarlier {
                ProgressView()
            } else {
                Text(.transcriptEarlier)
            }
        }
        .buttonStyle(.glass)
        .frame(maxWidth: .infinity)
        .accessibilityIdentifier(AccessibilityID.transcriptEarlier)
    }
}

struct TurnView: View, Equatable {
    let turn: TurnContent

    var body: some View {
        VStack(alignment: .leading, spacing: Space.medium) {
            ForEach(turn.outline.rows) { row in
                RowView(row: row, texts: turn.texts)
            }
            ForEach(turn.outline.waiting) { message in
                MessageBubble(draft: message.draft, isWaiting: true)
            }
            TurnFooter(outline: turn.outline)
        }
    }
}

private struct RowView: View {
    let row: Row
    let texts: [UInt64: [MarkdownBlock]]

    var body: some View {
        switch row {
        case .message(let message, _):
            MessageBubble(draft: message.draft, isWaiting: false)
        case .text(let id, let text):
            MarkdownText(blocks: texts[id] ?? [], text: text)
        case .steps(_, let groups):
            StepList(groups: groups)
        case .asked(_, let answered):
            AskedView(answered: answered)
        case .work(_, let label, let blocks):
            WorkFold(label: label, blocks: blocks, texts: texts)
        }
    }
}

struct MarkdownText: View {
    let blocks: [MarkdownBlock]
    let text: String

    var body: some View {
        if !blocks.isEmpty {
            MarkdownBlocksView(blocks: blocks)
        } else {
            Text(verbatim: text)
                .font(.mino.body)
        }
    }
}

private struct WorkFold: View {
    let label: WorkLabel
    let blocks: [WorkBlock]
    let texts: [UInt64: [MarkdownBlock]]
    @State private var isExpanded = false

    var body: some View {
        DisclosureGroup(isExpanded: $isExpanded) {
            VStack(alignment: .leading, spacing: Space.medium) {
                ForEach(blocks) { block in
                    switch block {
                    case .text(let id, let text):
                        MarkdownText(blocks: texts[id] ?? [], text: text)
                    case .steps(_, let groups):
                        StepList(groups: groups)
                    }
                }
            }
            .padding(.top, Space.small)
        } label: {
            Text(verbatim: StepText.label(label))
                .font(.mino.callout)
                .foregroundStyle(.mino.mutedForeground)
                .accessibilityIdentifier(AccessibilityID.transcriptWork)
        }
        .tint(.mino.mutedForeground)
    }
}

private struct AskedView: View {
    let answered: [Asked]

    var body: some View {
        VStack(alignment: .leading, spacing: Space.medium) {
            ForEach(answered, id: \.question) { asked in
                Text(verbatim: asked.question)
                    .font(.mino.body)
                if let answer = asked.answer {
                    MessageBubble(draft: Draft(text: answer, attachments: []), isWaiting: false)
                }
            }
        }
    }
}

struct MessageBubble: View {
    let draft: Draft
    let isWaiting: Bool

    var body: some View {
        VStack(alignment: .trailing, spacing: Space.extraSmall) {
            if !draft.attachments.isEmpty {
                Label(.messagePhotos(draft.attachments.count), systemImage: "photo")
                    .font(.mino.footnote)
                    .foregroundStyle(.mino.mutedForeground)
            }
            Text(verbatim: draft.text)
                .font(.mino.body)
                .textSelection(.enabled)
                .padding(.horizontal, Space.medium)
                .padding(.vertical, Space.small)
                .background(.mino.muted, in: .rect(cornerRadius: Radius.extraLarge))
            if isWaiting {
                Text(.messageQueued)
                    .font(.mino.caption)
                    .foregroundStyle(.mino.mutedForeground)
            }
        }
        .opacity(isWaiting ? Self.waitingOpacity : 1)
        .frame(maxWidth: .infinity, alignment: .trailing)
        .padding(.leading, Space.section)
    }

    private static let waitingOpacity = 0.6
}

#Preview {
    NavigationStack {
        ScrollView {
            TurnView(turn: TurnContent(outline: Sample.turn, texts: [:]))
                .padding(Space.large)
        }
    }
}
