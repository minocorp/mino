import DesignSystem
import MinoCore
import SwiftUI

struct TurnFooter: View {
    let outline: TurnOutline

    var body: some View {
        if outline.ending == nil, outline.question == nil {
            ProgressRow(step: outline.running?.step, startedAtMs: outline.startedAtMs)
        }
        if outline.showsStopped {
            Label(.turnStopped, systemImage: "stop.circle")
                .font(.mino.callout)
                .foregroundStyle(.mino.mutedForeground)
        }
        if case .some(.failed(let message)) = outline.ending {
            Label {
                Text(verbatim: message)
            } icon: {
                Image(systemName: "exclamationmark.triangle")
            }
            .font(.mino.callout)
            .foregroundStyle(.mino.destructive)
        }
        if outline.ending != nil, !outline.changes.isEmpty {
            ChangesCard(turn: outline.id, changes: outline.changes)
        }
    }
}

private struct ProgressRow: View {
    let step: Step?
    let startedAtMs: UInt64

    var body: some View {
        HStack(spacing: Space.small) {
            ProgressView()
                .controlSize(.small)
            Text(StepText.progress(step))
                .lineLimit(1)
                .truncationMode(.middle)
            Spacer(minLength: Space.small)
            TimelineView(.periodic(from: .now, by: 1)) { context in
                Text(
                    verbatim: Elapsed.text(
                        since: Date(milliseconds: startedAtMs),
                        now: context.date,
                    )
                )
                .monospacedDigit()
            }
        }
        .font(.mino.callout)
        .foregroundStyle(.mino.mutedForeground)
    }
}

private struct ChangesCard: View {
    let turn: UInt64
    let changes: [FileChange]

    var body: some View {
        VStack(alignment: .leading, spacing: Space.small) {
            HStack(spacing: Space.small) {
                Text(.changesCount(changes.count))
                    .font(.mino.callout.weight(.semibold))
                LineCounts(added: total(\.added), removed: total(\.removed))
                Spacer()
                NavigationLink(value: ChangesRoute(turn: turn)) {
                    Text(.changesReview)
                }
                .buttonStyle(.glass)
                .accessibilityIdentifier(AccessibilityID.changesReview)
            }
            ForEach(changes.prefix(Self.shownFiles), id: \.path) { change in
                ChangedFileRow(change: change)
            }
            if changes.count > Self.shownFiles {
                Text(.changesMore(changes.count - Self.shownFiles))
                    .font(.mino.footnote)
                    .foregroundStyle(.mino.mutedForeground)
            }
        }
        .padding(Space.medium)
        .background(.mino.card, in: .rect(cornerRadius: Radius.extraLarge))
        .overlay {
            RoundedRectangle(cornerRadius: Radius.extraLarge)
                .strokeBorder(.mino.border)
        }
    }

    private func total(_ count: KeyPath<FileChange, UInt32>) -> UInt32 {
        changes.reduce(0) { $0 + $1[keyPath: count] }
    }

    private static let shownFiles = 4
}

private struct ChangedFileRow: View {
    let change: FileChange

    var body: some View {
        HStack(spacing: Space.small) {
            Image(systemName: "doc")
                .foregroundStyle(.mino.mutedForeground)
            Text(verbatim: FilePath.name(change.path))
                .lineLimit(1)
            Text(verbatim: FilePath.folder(change.path))
                .foregroundStyle(.mino.mutedForeground)
                .lineLimit(1)
                .truncationMode(.head)
            Spacer(minLength: Space.small)
            LineCounts(added: change.added, removed: change.removed)
        }
        .font(.mino.footnote)
    }
}

#Preview {
    NavigationStack {
        TurnFooter(outline: Sample.turn)
            .padding(Space.large)
    }
}
