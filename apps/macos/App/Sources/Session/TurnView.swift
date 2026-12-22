import DesignSystem
import MinoCore
import SwiftUI

struct TurnView: View {
    let turn: TurnContent
    let model: SessionModel
    let isLast: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: Self.gap) {
            ForEach(turn.earlierRows) { row in
                RowView(row: row, turn: turn, model: model)
            }
            ReplyGroup(turn: turn, model: model)
            if isLast, model.isWorking {
                LiveRow(
                    step: turn.outline.running?.step,
                    since: model.item?.session.workingSinceMs,
                )
            }
            ForEach(turn.outline.waiting) { message in
                MessageBubble(
                    text: message.draft.text,
                    attachments: message.draft.attachments,
                    host: model.ref.computer.rawValue,
                    isWaiting: true,
                )
            }
        }
    }

    static let gap: CGFloat = 20
}

private struct ReplyGroup: View {
    let turn: TurnContent
    let model: SessionModel
    @State private var hover = HoverState()

    var body: some View {
        let reply = turn.replyRows
        let hasContent =
            !reply.isEmpty || turn.failure != nil || !turn.outline.changes.isEmpty
            || turn.outline.showsStopped
        if hasContent {
            VStack(alignment: .leading, spacing: TurnView.gap) {
                ForEach(reply) { row in
                    RowView(row: row, turn: turn, model: model)
                }
                if turn.outline.showsStopped {
                    Text(.turnStopped)
                        .foregroundStyle(.mino.mutedForeground)
                }
                if let failure = turn.failure {
                    Text(verbatim: failure)
                        .foregroundStyle(.mino.destructive)
                        .textSelection(.enabled)
                }
                if !turn.outline.changes.isEmpty {
                    ChangesCard(changes: turn.outline.changes, turn: turn.id, model: model)
                }
            }
            .onHover { hover.isOverContent = $0 }
            .overlay(alignment: .bottomLeading) {
                if let text = turn.replyText {
                    CopyButton(text: text)
                        .offset(x: -Space.small + 2, y: CopyButton.defaultSide + 2)
                        .opacity(hover.isShown ? 1 : 0)
                        .onHover { hover.isOverActions = $0 }
                }
            }
            .contextMenu {
                if let text = turn.replyText {
                    Button(.copyReply) {
                        Clipboard.copy(text)
                    }
                }
            }
        }
    }
}

struct HoverState {
    var isOverContent = false
    var isOverActions = false

    var isShown: Bool {
        isOverContent || isOverActions
    }
}

struct RowView: View {
    let row: Row
    let turn: TurnContent
    let model: SessionModel

    var body: some View {
        switch row {
        case .message(let message, let opensTurn):
            MessageBubble(
                text: message.draft.text,
                attachments: message.draft.attachments,
                host: model.ref.computer.rawValue,
                undo: opensTurn && model.canUndo ? UndoTarget(turn: turn.id, model: model) : nil,
            )
        case .text(let id, _):
            MarkdownView(pieces: turn.pieces[id] ?? [])
        case .steps(let id, let groups):
            StepSummaryView(id: id, groups: groups, model: model)
        case .asked(_, let answered):
            AskedView(answered: answered, host: model.ref.computer.rawValue)
        case .work(let id, let label, let blocks):
            WorkFold(id: id, label: label, blocks: blocks, turn: turn, model: model)
        }
    }
}

private struct AskedView: View {
    let answered: [Asked]
    let host: String

    var body: some View {
        VStack(alignment: .leading, spacing: TurnView.gap) {
            ForEach(Array(answered.enumerated()), id: \.offset) { _, asked in
                ProseView(text: MessageText.plain(asked.question))
                    .frame(maxWidth: .infinity, alignment: .leading)
                if let answer = asked.answer {
                    MessageBubble(text: answer, attachments: [], host: host)
                }
            }
        }
    }
}

struct LiveRow: View {
    let step: Step?
    let since: UInt64?

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            HStack(spacing: Space.small) {
                BreathingDot(side: Self.dotSide)
                Text(StepText.progress(step))
                    .lineLimit(1)
                if let since {
                    Text(
                        verbatim: Elapsed.text(since: Date(milliseconds: since), now: context.date)
                    )
                    .monospacedDigit()
                    .fixedSize()
                }
            }
            .foregroundStyle(.mino.mutedForeground)
        }
    }

    private static let dotSide: CGFloat = 6
}

enum Clipboard {
    static func copy(_ text: String) {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(text, forType: .string)
    }
}
