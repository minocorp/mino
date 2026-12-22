import DesignSystem
import MinoCore
import SwiftUI

struct ChangesCard: View {
    let changes: [FileChange]
    let turn: UInt64
    let model: SessionModel
    @State private var isListed = false

    var body: some View {
        let isFolded = changes.count > Self.foldOver && !isListed
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: Space.small) {
                Text(.filesChanged(changes.count))
                LineCounts(
                    added: changes.reduce(0) { $0 + $1.added },
                    removed: changes.reduce(0) { $0 + $1.removed },
                )
                Spacer(minLength: Space.small)
                Button(.review) {
                    let isReviewing = model.panel.reviewedTurn == turn
                    model.review(isReviewing ? nil : ReviewTarget(turn: turn, path: nil))
                }
                .buttonStyle(.mino(.secondary, size: .compact))
            }
            .foregroundStyle(.mino.mutedForeground)
            .padding(.leading, Space.medium)
            .padding(.trailing, Space.extraSmall + 2)
            .frame(height: Self.headerHeight)
            VStack(alignment: .leading, spacing: 0) {
                ForEach(shown(isFolded), id: \.path) { change in
                    ChangeRow(change: change) {
                        model.review(ReviewTarget(turn: turn, path: change.path))
                    }
                }
                if isFolded {
                    ListButton {
                        isListed = true
                    } label: {
                        Text(.moreFiles(changes.count - Self.shownFolded))
                            .foregroundStyle(.mino.mutedForeground)
                    }
                }
            }
            .padding(.horizontal, Space.extraSmall + 2)
            .padding(.bottom, Space.extraSmall + 2)
        }
        .overlay {
            RoundedRectangle(cornerRadius: Radius.large)
                .strokeBorder(.mino.border)
        }
    }

    private func shown(_ isFolded: Bool) -> [FileChange] {
        isFolded ? Array(changes.prefix(Self.shownFolded)) : changes
    }

    private static let foldOver = 4
    private static let shownFolded = 3
    private static let headerHeight: CGFloat = 36
}

private struct ChangeRow: View {
    let change: FileChange
    let review: () -> Void

    var body: some View {
        ListButton(action: review) {
            FileNameLabel(path: change.path)
            LineCounts(added: change.added, removed: change.removed)
        }
        .contextMenu {
            Button(.review, action: review)
            Button(.copyPath) {
                Clipboard.copy(change.path)
            }
        }
    }
}

struct ListButton<Label: View>: View {
    let action: () -> Void
    @ViewBuilder let label: () -> Label
    @State private var isHovered = false

    var body: some View {
        Button(action: action) {
            HStack(spacing: Space.small) {
                label()
            }
            .padding(.horizontal, Space.extraSmall + 2)
            .frame(maxWidth: .infinity, minHeight: Self.height, alignment: .leading)
            .background(
                isHovered ? Color.mino.muted : .clear,
                in: .rect(cornerRadius: Radius.medium),
            )
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .onHover { isHovered = $0 }
    }

    private static var height: CGFloat { 28 }
}
