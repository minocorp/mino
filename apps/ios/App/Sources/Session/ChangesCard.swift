import DesignSystem
import MinoCore
import SwiftUI

struct ChangesCard: View {
    let turn: UInt64
    let changes: [FileChange]

    var body: some View {
        NavigationLink(value: Route.review(.turn(turn))) {
            VStack(alignment: .leading, spacing: Space.medium) {
                HStack(spacing: Space.small) {
                    Text(.changesCount(changes.count))
                        .font(.mino.calloutMedium)
                    LineCounts(added: total(\.added), removed: total(\.removed))
                    Spacer()
                    Image(systemName: "chevron.right")
                        .font(.system(.footnote, weight: .semibold))
                        .foregroundStyle(.mino.subtleForeground)
                        .accessibilityHidden(true)
                }
                ForEach(shown, id: \.path) { change in
                    ChangedFileRow(change: change)
                }
                if changes.count > shown.count {
                    Text(.changesMore(changes.count - shown.count))
                        .font(.mino.footnote)
                        .foregroundStyle(.mino.mutedForeground)
                }
            }
            .padding(Space.large)
            .background(.mino.card, in: .rect(cornerRadius: Radius.large))
            .overlay {
                RoundedRectangle(cornerRadius: Radius.large)
                    .strokeBorder(.mino.border)
            }
            .contentShape(.rect)
        }
        .buttonStyle(.minoCard)
        .accessibilityIdentifier(AccessibilityID.changesReview)
    }

    private var shown: ArraySlice<FileChange> {
        changes.count > Self.foldAbove ? changes.prefix(Self.shownWhenFolded) : changes[...]
    }

    private func total(_ count: KeyPath<FileChange, UInt32>) -> UInt32 {
        changes.reduce(0) { $0 + $1[keyPath: count] }
    }

    private static let foldAbove = 4
    private static let shownWhenFolded = 3
}

private struct ChangedFileRow: View {
    let change: FileChange

    var body: some View {
        HStack(spacing: Space.small) {
            Text(verbatim: FilePath.name(change.path))
                .layoutPriority(1)
            Text(verbatim: FilePath.folder(change.path))
                .foregroundStyle(.mino.mutedForeground)
                .truncationMode(.head)
            Spacer(minLength: Space.small)
            LineCounts(added: change.added, removed: change.removed)
        }
        .font(.mino.footnote)
        .lineLimit(1)
    }
}

#Preview {
    NavigationStack {
        ChangesCard(turn: 1, changes: Sample.turn.changes)
            .padding(Space.large)
    }
}
