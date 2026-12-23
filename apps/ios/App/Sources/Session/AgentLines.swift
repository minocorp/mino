import DesignSystem
import MinoCore
import SwiftUI

struct AgentLines: View {
    let steps: [StepRow]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(steps) { row in
                if let subagent = row.step.subagent {
                    AgentLine(step: row.step, subagent: subagent)
                }
            }
        }
    }
}

private struct AgentLine: View {
    let step: Step
    let subagent: Subagent

    var body: some View {
        NavigationLink(value: route) {
            VStack(alignment: .leading, spacing: Space.extraSmall) {
                HStack(spacing: Space.small) {
                    Text(.stepAgent)
                        .foregroundStyle(.mino.mutedForeground)
                        .fixedSize()
                    Text(verbatim: step.target)
                        .lineLimit(1)
                    AgentResult(status: step.status)
                    Spacer(minLength: 0)
                    AgentTime(subagent: subagent)
                    Image(systemName: "chevron.right")
                        .font(.system(.caption2, weight: .semibold))
                        .foregroundStyle(.mino.subtleForeground)
                        .accessibilityHidden(true)
                }
                if step.status == .running, let doing = subagent.doing {
                    Text(StepText.progress(doing))
                        .foregroundStyle(.mino.mutedForeground)
                        .lineLimit(1)
                        .truncationMode(.middle)
                }
            }
            .font(.mino.callout)
            .padding(.vertical, Space.extraSmall)
            .frame(minHeight: TouchTarget.minimum)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier(AccessibilityID.transcriptAgent)
    }

    private var route: Route {
        .subagent(SubagentID(rawValue: subagent.id), name: step.target)
    }
}

private struct AgentResult: View {
    let status: StepStatus

    var body: some View {
        switch status {
        case .failed:
            Text(.stepFailed)
                .foregroundStyle(.mino.destructive)
                .fixedSize()
        case .stopped:
            Text(.stepStopped)
                .foregroundStyle(.mino.mutedForeground)
                .fixedSize()
        case .running:
            Spinner()
        case .done:
            EmptyView()
        }
    }
}

private struct AgentTime: View {
    let subagent: Subagent

    var body: some View {
        Group {
            if let ended = subagent.endedAtMs {
                Text(
                    verbatim: Elapsed.text(
                        since: Date(milliseconds: subagent.startedAtMs),
                        now: Date(milliseconds: ended),
                    )
                )
                .monospacedDigit()
            } else {
                ElapsedText(since: Date(milliseconds: subagent.startedAtMs))
            }
        }
        .foregroundStyle(.mino.mutedForeground)
        .fixedSize()
    }
}

#Preview {
    NavigationStack {
        AgentLines(steps: [Sample.agent])
            .padding(Space.large)
    }
}
