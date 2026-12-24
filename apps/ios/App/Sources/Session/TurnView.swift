import DesignSystem
import MinoCore
import SwiftUI
import TranscriptUI

struct TurnView: View {
    let turn: TurnContent
    let model: SessionModel
    let undo: ((UInt64, UndoScope) -> Void)?

    var body: some View {
        VStack(alignment: .leading, spacing: Space.large) {
            if let task = turn.outline.wokenBy {
                WokenLine(task: task)
            }
            ForEach(turn.outline.rows) { row in
                TurnRow(row: row, turn: turn, model: model, undo: undo)
            }
            if turn.outline.showsStopped {
                Text(.turnStopped)
                    .font(.mino.callout)
                    .foregroundStyle(.mino.mutedForeground)
            }
            if case .some(.failed(let message)) = turn.outline.ending {
                Text(verbatim: message)
                    .font(.mino.body)
                    .foregroundStyle(.mino.destructive)
                    .textSelection(.enabled)
            }
            if turn.outline.ending != nil, !turn.outline.changes.isEmpty {
                ChangesCard(turn: turn.id, changes: turn.outline.changes)
            }
            ForEach(turn.outline.waiting) { message in
                WaitingBubble(draft: message.draft)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct WokenLine: View {
    let task: EndedTask

    var body: some View {
        HStack(spacing: Space.small) {
            Image(systemName: "terminal")
                .font(.system(.footnote))
                .accessibilityHidden(true)
            Text(StepText.ending(task))
                .lineLimit(1)
                .truncationMode(.middle)
        }
        .font(.mino.callout)
        .foregroundStyle(.mino.mutedForeground)
    }
}

private struct TurnRow: View {
    let row: Row
    let turn: TurnContent
    let model: SessionModel
    let undo: ((UInt64, UndoScope) -> Void)?

    var body: some View {
        switch row {
        case .message(let message, let opensTurn):
            SentBubble(
                draft: message.draft,
                changedFiles: model.changedFiles(since: turn.id),
                undo: opensTurn ? undo.map { undo in { undo(turn.id, $0) } } : nil,
            )
        case .text(let id, let text):
            ReplyText(blocks: turn.texts[id] ?? [], text: text)
        case .steps(_, let groups):
            StepsFold(groups: groups)
        case .agents(_, let steps):
            AgentLines(steps: steps)
        case .images(_, let images):
            ShownImages(images: images)
        case .asked(_, let answered):
            AnsweredRow(answered: answered)
        case .work(_, let label, let blocks):
            WorkFold(label: label, blocks: blocks, texts: turn.texts)
        }
    }
}

struct ReplyText: View {
    let blocks: [MarkdownBlock]
    let text: String

    var body: some View {
        if blocks.isEmpty {
            Text(verbatim: text)
                .font(.mino.body)
                .lineSpacing(ReadingLine.body)
        } else {
            MarkdownBlocksView(blocks: blocks)
        }
    }
}

private struct AnsweredRow: View {
    let answered: [Asked]

    var body: some View {
        VStack(alignment: .leading, spacing: Space.medium) {
            ForEach(answered, id: \.question) { asked in
                ProseText(markdown: asked.question)
                if let answer = asked.answer {
                    MessageBubble(draft: Draft(text: answer, attachments: []))
                }
            }
        }
    }
}

#Preview {
    ScrollView {
        TurnView(
            turn: TurnContent(outline: Sample.turn, texts: [:]),
            model: SessionModel(ref: Sample.ref),
        ) { _, _ in }
        .padding(Space.large)
    }
}
