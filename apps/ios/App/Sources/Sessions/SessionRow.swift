import DesignSystem
import MinoCore
import SwiftUI

struct SessionRow: View {
    let item: InboxItem

    var body: some View {
        HStack(alignment: .top, spacing: Space.medium) {
            AgentAvatar(agent: item.session.choice.agent)
                .opacity(item.isOffline ? Self.offlineOpacity : 1)
            VStack(alignment: .leading, spacing: Space.extraSmall / 2) {
                HStack(alignment: .firstTextBaseline, spacing: Space.small) {
                    Text(verbatim: item.session.title)
                        .font(.mino.body.weight(needsYou ? .semibold : .regular))
                        .foregroundStyle(item.isOffline ? .mino.mutedForeground : .mino.foreground)
                        .lineLimit(1)
                    Spacer(minLength: Space.small)
                    AgeText(milliseconds: item.session.updatedAtMs)
                }
                if !item.place.isEmpty {
                    Text(verbatim: item.place)
                        .font(.mino.footnote)
                        .foregroundStyle(.mino.mutedForeground)
                        .lineLimit(1)
                }
                SessionStatusLine(status: item.session.status)
            }
        }
        .padding(.vertical, Space.extraSmall)
        .overlay(alignment: .topLeading) {
            if item.session.isUnread {
                UnreadDot()
                    .offset(x: -Space.medium, y: Space.large)
            }
        }
    }

    private var needsYou: Bool {
        item.session.isUnread || item.session.status == .question || item.session.status == .failed
    }

    private static let offlineOpacity = 0.5
}

struct AgeText: View {
    let milliseconds: UInt64

    var body: some View {
        TimelineView(.periodic(from: .now, by: Self.refresh)) { context in
            Text(Age.resource(since: Date(milliseconds: milliseconds), now: context.date))
                .font(.mino.footnote.monospacedDigit())
                .foregroundStyle(.mino.mutedForeground)
        }
    }

    private static let refresh: TimeInterval = 30
}

private struct SessionStatusLine: View {
    let status: SessionStatus

    var body: some View {
        switch status {
        case .question:
            HStack(spacing: Space.small) {
                Image(systemName: "questionmark.bubble")
                    .accessibilityHidden(true)
                Text(.statusQuestion)
            }
            .foregroundStyle(.mino.warning)
            .font(.mino.footnote)
        case .failed:
            HStack(spacing: Space.small) {
                Image(systemName: "exclamationmark.triangle")
                    .accessibilityHidden(true)
                Text(.statusFailed)
            }
            .foregroundStyle(.mino.destructive)
            .font(.mino.footnote)
        case .working:
            HStack(spacing: Space.small) {
                ProgressView()
                    .controlSize(.mini)
                Text(.statusWorking)
            }
            .font(.mino.footnote)
            .foregroundStyle(.mino.mutedForeground)
        case .idle:
            EmptyView()
        }
    }
}

private struct UnreadDot: View {
    var body: some View {
        Circle()
            .fill(.mino.signal)
            .frame(width: Space.small, height: Space.small)
            .accessibilityLabel(Text(.statusUnread))
    }
}

#Preview {
    List {
        SessionRow(item: Sample.item)
    }
}
