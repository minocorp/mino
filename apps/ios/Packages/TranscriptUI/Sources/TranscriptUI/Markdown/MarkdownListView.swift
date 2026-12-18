import DesignSystem
import MinoCore
import SwiftUI

struct MarkdownListView: View {
    let start: UInt64?
    let items: [MarkdownListItem]

    var body: some View {
        VStack(alignment: .leading, spacing: Space.extraSmall) {
            ForEach(Array(items.enumerated()), id: \.offset) { index, item in
                HStack(alignment: .firstTextBaseline, spacing: Space.small) {
                    marker(for: item, at: index)
                        .font(.mino.body)
                        .foregroundStyle(.mino.mutedForeground)
                    MarkdownBlocksView(blocks: item.blocks)
                }
            }
        }
    }

    @ViewBuilder
    private func marker(for item: MarkdownListItem, at index: Int) -> some View {
        if let task = item.task {
            TaskMarker(task: task)
        } else if let start {
            Text(verbatim: "\(start + UInt64(index)).")
                .monospacedDigit()
        } else {
            Text(verbatim: "•")
        }
    }
}

private struct TaskMarker: View {
    let task: MarkdownTask

    var body: some View {
        switch task {
        case .done:
            Image(systemName: "checkmark.square.fill")
                .foregroundStyle(.mino.primary)
                .accessibilityLabel(Text(.markdownTaskDone))
        case .open:
            Image(systemName: "square")
                .accessibilityLabel(Text(.markdownTaskOpen))
        }
    }
}
