import DesignSystem
import MinoCore
import SwiftUI

struct BackgroundLine: View {
    let tasks: [BackgroundTask]
    let open: () -> Void

    var body: some View {
        Button(action: open) {
            HStack(spacing: Space.small) {
                Image(systemName: "terminal")
                    .font(.system(.footnote))
                    .foregroundStyle(.mino.mutedForeground)
                    .accessibilityHidden(true)
                if tasks.count == 1, let task = tasks.first {
                    Text(verbatim: task.shownTitle)
                        .lineLimit(1)
                        .truncationMode(.middle)
                    Spacer(minLength: Space.small)
                    ElapsedText(since: task.startedAt)
                        .foregroundStyle(.mino.mutedForeground)
                        .fixedSize()
                } else {
                    Text(.backgroundCount(tasks.count))
                    Spacer(minLength: Space.small)
                }
                Image(systemName: "chevron.right")
                    .font(.system(.caption2, weight: .semibold))
                    .foregroundStyle(.mino.subtleForeground)
                    .accessibilityHidden(true)
            }
            .font(.mino.callout)
            .padding(.horizontal, Space.large)
            .frame(minHeight: TouchTarget.minimum)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier(AccessibilityID.backgroundTasks)
    }
}

#Preview {
    DockSurface {
        BackgroundLine(tasks: [Sample.task]) {}
    }
}
