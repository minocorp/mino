import DesignSystem
import MinoCore
import SwiftUI

struct SessionLine: View {
    let item: InboxItem

    var body: some View {
        HStack(spacing: Space.small) {
            SessionLineMark(item: item)
            Text(verbatim: item.session.title)
                .font(.mino.body)
                .foregroundStyle(item.isOffline ? .mino.mutedForeground : .mino.foreground)
                .lineLimit(1)
            Spacer(minLength: Space.medium)
            if let pullRequest = item.session.pullRequest {
                PullRequestMark(pullRequest: pullRequest)
                    .fixedSize()
            }
            SessionLineTrailing(item: item)
                .font(.mino.footnote)
                .foregroundStyle(.mino.mutedForeground)
                .fixedSize()
        }
        .padding(.leading, Self.inset)
        .padding(.trailing, item.isArchiveSuggested ? Self.archiveInset : Self.inset)
        .frame(minHeight: TouchTarget.minimum)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }

    static let inset = Space.extraLarge + Space.extraSmall
    private static let archiveInset = TouchTarget.minimum + Space.medium
}

private struct SessionLineMark: View {
    let item: InboxItem

    var body: some View {
        if let tone = item.tone {
            StatusLabel(tone: tone)
        } else if item.session.isPinned {
            Image(systemName: "pin.fill")
                .font(.system(.caption2))
                .foregroundStyle(.mino.subtleForeground)
                .accessibilityLabel(Text(.sessionPinned))
        }
    }
}

private struct SessionLineTrailing: View {
    let item: InboxItem

    var body: some View {
        if item.tone == .working {
            HStack(spacing: Space.extraSmall) {
                Text(StepText.activity(item.runningStep))
                ElapsedText(since: item.workingSince)
            }
        } else if item.tone == nil, !item.isOffline, !item.session.background.isEmpty {
            Image(systemName: "terminal")
                .accessibilityLabel(Text(.backgroundTitle))
        } else {
            AgeText(date: item.updatedAt)
        }
    }
}

#Preview {
    SessionLine(item: Sample.item)
}
