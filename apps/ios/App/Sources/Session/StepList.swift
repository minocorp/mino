import DesignSystem
import MinoCore
import SwiftUI

struct StepList: View {
    let groups: [StepGroup]

    var body: some View {
        VStack(alignment: .leading, spacing: Space.small) {
            ForEach(groups) { group in
                switch group {
                case .single(let step):
                    StepLine(step: step)
                case .looked(_, let steps):
                    LookedGroup(steps: steps)
                }
            }
        }
    }
}

private struct LookedGroup: View {
    let steps: [StepRow]
    @State private var isExpanded = false

    var body: some View {
        DisclosureGroup(isExpanded: $isExpanded) {
            VStack(alignment: .leading, spacing: Space.small) {
                ForEach(steps) { step in
                    StepLine(step: step)
                }
            }
            .padding(.top, Space.small)
        } label: {
            Label {
                Text(verbatim: StepText.looked(steps))
            } icon: {
                Image(systemName: "magnifyingglass")
            }
            .font(.mino.callout)
            .foregroundStyle(.mino.mutedForeground)
        }
        .tint(.mino.mutedForeground)
    }
}

struct StepLine: View {
    let step: StepRow

    var body: some View {
        NavigationLink(value: step) {
            HStack(spacing: Space.small) {
                Image(systemName: StepText.symbol(step.step.action))
                    .foregroundStyle(.mino.mutedForeground)
                    .frame(width: Space.large)
                Text(StepText.verb(step.step.action))
                    .foregroundStyle(.mino.mutedForeground)
                Text(verbatim: StepText.shownTarget(step.step))
                    .font(step.step.action == .run ? .mino.code : .mino.callout)
                    .lineLimit(1)
                    .truncationMode(.middle)
                Spacer(minLength: Space.small)
                StepTrailing(step: step.step)
            }
            .font(.mino.callout)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier(AccessibilityID.transcriptStep)
    }
}

private struct StepTrailing: View {
    let step: Step

    var body: some View {
        HStack(spacing: Space.small) {
            switch step.status {
            case .failed:
                Text(.stepFailed)
                    .foregroundStyle(.mino.destructive)
            case .stopped:
                Text(.stepStopped)
                    .foregroundStyle(.mino.mutedForeground)
            case .running:
                ProgressView()
                    .controlSize(.mini)
            case .done:
                LineCounts(added: step.added, removed: step.removed)
            }
            Image(systemName: "chevron.right")
                .font(.mino.caption)
                .foregroundStyle(.mino.mutedForeground)
        }
    }
}

struct LineCounts: View {
    let added: UInt32
    let removed: UInt32

    var body: some View {
        HStack(spacing: Space.extraSmall) {
            if added > 0 {
                Text(.linesAdded(Int(added)))
                    .foregroundStyle(.mino.success)
            }
            if removed > 0 {
                Text(.linesRemoved(Int(removed)))
                    .foregroundStyle(.mino.destructive)
            }
        }
        .font(.mino.footnote.monospacedDigit())
    }
}

#Preview {
    NavigationStack {
        StepList(groups: [.single(step: Sample.step)])
            .padding(Space.large)
    }
}
