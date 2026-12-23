import DesignSystem
import MinoCore
import SwiftUI

struct MarkdownListView: View {
    let start: UInt64?
    let items: [MarkdownListItem]

    var body: some View {
        VStack(alignment: .leading, spacing: Space.small) {
            ForEach(Array(items.enumerated()), id: \.offset) { index, item in
                HStack(alignment: .firstTextBaseline, spacing: Space.small) {
                    ListMarker(task: item.task, number: start.map { $0 + UInt64(index) })
                    MarkdownBlocksView(blocks: item.blocks, spacing: Space.small)
                }
            }
        }
    }
}

private struct ListMarker: View {
    let task: MarkdownTask?
    let number: UInt64?

    var body: some View {
        Group {
            if let task {
                TaskMarker(task: task)
            } else if let number {
                Text(verbatim: "\(number).")
                    .monospacedDigit()
            } else {
                Text(verbatim: "•")
            }
        }
        .font(.mino.body)
        .foregroundStyle(.mino.subtleForeground)
        .frame(minWidth: Space.large, alignment: .trailing)
    }
}

private struct TaskMarker: View {
    let task: MarkdownTask

    var body: some View {
        switch task {
        case .done:
            Image(systemName: "checkmark.square.fill")
                .foregroundStyle(.mino.foreground)
                .accessibilityLabel(Text(.markdownTaskDone))
        case .open:
            Image(systemName: "square")
                .accessibilityLabel(Text(.markdownTaskOpen))
        }
    }
}
