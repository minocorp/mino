import DesignSystem
import MinoCore
import SwiftUI

struct SessionDot: View {
    let item: InboxItem

    var body: some View {
        if !item.isOffline {
            switch item.session.status {
            case .working:
                BreathingDot(side: Self.workingSide)
                    .padding(.trailing, Space.extraSmall)
                    .accessibilityLabel(Text(.badgeWorking))
            case .question:
                Circle()
                    .fill(.mino.warning)
                    .frame(width: Self.statusSide, height: Self.statusSide)
                    .padding(.trailing, Space.extraSmall)
                    .accessibilityLabel(Text(.badgeQuestion))
            case .failed:
                Circle()
                    .fill(.mino.destructive)
                    .frame(width: Self.statusSide, height: Self.statusSide)
                    .padding(.trailing, Space.extraSmall)
                    .accessibilityLabel(Text(.badgeFailed))
            case .idle:
                if item.session.isUnread {
                    Circle()
                        .fill(.mino.primary)
                        .frame(width: Self.statusSide, height: Self.statusSide)
                        .padding(.trailing, Space.extraSmall)
                        .accessibilityLabel(Text(.badgeUnread))
                }
            }
        }
    }

    private static let workingSide: CGFloat = 5
    private static let statusSide: CGFloat = 6
}
