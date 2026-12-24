import DesignSystem
import MinoCore
import SwiftUI

struct SessionButton: View {
    let item: InboxItem
    let space: Namespace.ID
    let shape: Shape
    @Environment(NavigationModel.self) private var navigation

    enum Shape {
        case card
        case line
    }

    var body: some View {
        Button {
            navigation.open(item.id)
        } label: {
            switch shape {
            case .card:
                SessionCard(item: item)
            case .line:
                SessionLine(item: item)
            }
        }
        .buttonStyle(.minoCard)
        .accessibilityIdentifier(AccessibilityID.homeSession)
        .overlay(alignment: .bottomTrailing) {
            if item.isArchiveSuggested {
                SuggestedArchiveButton(item: item)
                    .padding(.trailing, shape == .line ? Space.medium : 0)
            }
        }
        .matchedTransitionSource(id: item.id, in: space) { source in
            source.clipShape(.rect(cornerRadius: Radius.extraLarge))
        }
        .homeRow(insets)
        .swipeActions {
            SessionSwipeActions(item: item)
        }
        .sessionMenu(item)
    }

    private var insets: EdgeInsets {
        switch shape {
        case .card:
            EdgeInsets(
                top: 0,
                leading: Space.medium,
                bottom: Space.small,
                trailing: Space.medium,
            )
        case .line:
            EdgeInsets()
        }
    }
}

private struct SuggestedArchiveButton: View {
    let item: InboxItem
    @Environment(HomeModel.self) private var home

    var body: some View {
        Button {
            home.setArchived(true, item.id)
        } label: {
            Label(.sessionArchive, systemImage: "archivebox")
                .labelStyle(.iconOnly)
                .font(.mino.callout)
                .foregroundStyle(.mino.mutedForeground)
                .frame(width: TouchTarget.minimum, height: TouchTarget.minimum)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier(AccessibilityID.sessionSuggestedArchive)
    }
}

private struct SessionSwipeActions: View {
    let item: InboxItem
    @Environment(HomeModel.self) private var home

    var body: some View {
        if !item.isOffline {
            if item.session.isUnread, item.tone == .failed || item.tone == .unread {
                Button(.sessionConfirm, systemImage: "checkmark") {
                    home.confirm(item.id)
                }
                .tint(.mino.signalFill)
                .accessibilityIdentifier(AccessibilityID.sessionConfirm)
            }
            Button(.sessionArchive, systemImage: "archivebox") {
                home.setArchived(true, item.id)
            }
            .tint(.mino.segment)
            .accessibilityIdentifier(AccessibilityID.sessionArchive)
        }
    }
}

#Preview {
    @Previewable @Namespace var space
    List {
        SessionButton(item: Sample.item, space: space, shape: .line)
    }
    .environment(HomeModel())
    .environment(NavigationModel())
}
