import DesignSystem
import MinoCore
import SwiftUI

struct SessionBadge: View {
    let item: InboxItem
    let grouping: Grouping
    let now: Date

    var body: some View {
        Group {
            if item.isOffline {
                if grouping != .host {
                    Text(.badgeOffline)
                        .foregroundStyle(.mino.mutedForeground)
                }
            } else {
                OnlineBadge(session: item.session, now: now)
            }
        }
        .font(.mino.caption)
        .monospacedDigit()
        .fixedSize()
    }
}

private struct OnlineBadge: View {
    let session: Session
    let now: Date

    var body: some View {
        switch session.status {
        case .working:
            HStack(spacing: Space.extraSmall) {
                Spinner(side: Self.spinner)
                Text(
                    Age.resource(
                        since: Date(milliseconds: session.workingSinceMs ?? session.updatedAtMs),
                        now: now,
                    )
                )
            }
            .foregroundStyle(.mino.mutedForeground)
            .accessibilityLabel(Text(.badgeWorking))
        case .question:
            Text(.badgeQuestion)
                .fontWeight(.medium)
                .foregroundStyle(.mino.warning)
        case .failed:
            Text(.badgeFailed)
                .fontWeight(.medium)
                .foregroundStyle(.mino.destructive)
        case .idle:
            if session.isUnread {
                Circle()
                    .fill(.mino.primary)
                    .frame(width: Space.small, height: Space.small)
                    .accessibilityLabel(Text(.badgeUnread))
            } else {
                Text(Age.resource(since: Date(milliseconds: session.updatedAtMs), now: now))
                    .foregroundStyle(.mino.mutedForeground)
            }
        }
    }

    private static let spinner: CGFloat = 12
}
