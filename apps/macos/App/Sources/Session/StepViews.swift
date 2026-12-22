import DesignSystem
import MinoCore
import SwiftUI

struct StepSummaryView: View {
    let id: UInt64
    let groups: [StepGroup]
    let model: SessionModel
    var isListed = false

    var body: some View {
        if isListed || groups.count == 1 {
            StepList(groups: groups, model: model)
        } else {
            Disclosure(key: "steps-\(id)", model: model, isQuiet: true) {
                Text(verbatim: StepText.summary(of: groups.flatMap(\.steps)))
                    .foregroundStyle(.mino.mutedForeground)
            } content: {
                StepList(groups: groups, model: model)
                    .padding(.top, Space.extraSmall + 2)
                    .padding(.leading, Space.large)
            }
        }
    }
}

private struct StepList: View {
    let groups: [StepGroup]
    let model: SessionModel

    var body: some View {
        VStack(alignment: .leading, spacing: Space.extraSmall + 2) {
            ForEach(groups) { group in
                switch group {
                case .single(let row):
                    StepLine(row: row, model: model)
                case .looked(let id, let steps):
                    Disclosure(key: "looked-\(id)", model: model, isQuiet: true) {
                        Text(verbatim: StepText.looked(steps))
                            .foregroundStyle(.mino.mutedForeground)
                    } content: {
                        DetailLines(lines: steps.map { StepText.lookedAt($0.step) })
                    }
                }
            }
        }
    }
}

private struct StepLine: View {
    let row: StepRow
    let model: SessionModel

    var body: some View {
        switch row.step.action {
        case .browse, .use:
            StepLabel(step: row.step)
        case .run, .read, .edit, .search:
            Disclosure(key: "step-\(row.id)", model: model, isQuiet: true) {
                StepLabel(step: row.step)
            } content: {
                StepOutput(step: row.id, model: model)
            }
            .contextMenu {
                Button(row.step.action == .run ? .copyCommand : .copyPath) {
                    Clipboard.copy(row.step.target)
                }
            }
        }
    }
}

struct StepLabel: View {
    let step: Step

    var body: some View {
        HStack(spacing: Space.small) {
            Text(StepText.verb(step.action))
                .foregroundStyle(.mino.mutedForeground)
                .fixedSize()
            Text(verbatim: StepText.shownTarget(step))
                .lineLimit(1)
                .truncationMode(.tail)
                .help(Text(verbatim: step.target))
            LineCounts(added: step.added, removed: step.removed)
            switch step.status {
            case .failed:
                Text(.stepFailed)
                    .foregroundStyle(.mino.destructive)
                    .fixedSize()
            case .stopped:
                Text(.stepStopped)
                    .foregroundStyle(.mino.mutedForeground)
                    .fixedSize()
            case .running, .done:
                EmptyView()
            }
        }
    }
}

private struct StepOutput: View {
    let step: UInt64
    let model: SessionModel

    var body: some View {
        Group {
            if let text = model.outputs[step] {
                DetailLines(
                    lines: text.isEmpty
                        ? [String(localized: .noOutput)] : text.components(separatedBy: "\n")
                )
            } else {
                Spinner()
                    .padding(.top, Space.small)
            }
        }
        .task { await model.loadOutput(of: step) }
    }
}

struct WorkFold: View {
    let id: UInt64
    let label: WorkLabel
    let blocks: [WorkBlock]
    let turn: TurnContent
    let model: SessionModel

    var body: some View {
        Disclosure(key: "work-\(id)", model: model, isQuiet: true) {
            Text(verbatim: StepText.label(label))
                .foregroundStyle(.mino.mutedForeground)
        } content: {
            VStack(alignment: .leading, spacing: Space.medium) {
                ForEach(blocks) { block in
                    switch block {
                    case .text(let id, _):
                        MarkdownView(pieces: turn.pieces[id] ?? [])
                    case .steps(let id, let groups):
                        StepSummaryView(
                            id: id,
                            groups: groups,
                            model: model,
                            isListed: blocks.count == 1,
                        )
                    }
                }
            }
            .padding(.vertical, 2)
            .padding(.leading, Self.inset)
            .overlay(alignment: .leading) {
                Rectangle()
                    .fill(.mino.input)
                    .frame(width: 1)
            }
            .padding(.top, Self.top)
            .padding(.leading, Space.extraSmall + 2)
        }
    }

    private static let inset: CGFloat = 14
    private static let top: CGFloat = 10
}

extension StepGroup {
    var steps: [Step] {
        switch self {
        case .single(let row):
            [row.step]
        case .looked(_, let rows):
            rows.map(\.step)
        }
    }
}
