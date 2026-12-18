import DesignSystem
import MinoCore
import SwiftUI

struct MarkdownTableView: View {
    let alignments: [MarkdownAlignment]
    let header: [MarkdownCell]
    let rows: [MarkdownRow]

    var body: some View {
        ScrollView(.horizontal) {
            Grid(alignment: .leading, horizontalSpacing: Space.large, verticalSpacing: Space.small)
            {
                GridRow {
                    cells(header)
                        .font(.mino.body.weight(.medium))
                }
                Divider()
                ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                    GridRow {
                        cells(row.cells)
                            .font(.mino.body)
                    }
                }
            }
            .padding(.vertical, Space.extraSmall)
        }
        .scrollIndicators(.hidden)
    }

    private func cells(_ cells: [MarkdownCell]) -> some View {
        ForEach(Array(cells.enumerated()), id: \.offset) { index, cell in
            Text(MarkdownText(runs: cell.runs).attributed)
                .gridColumnAlignment(alignment(at: index))
        }
    }

    private func alignment(at index: Int) -> HorizontalAlignment {
        guard alignments.indices.contains(index) else { return .leading }
        switch alignments[index] {
        case .leading:
            return .leading
        case .center:
            return .center
        case .trailing:
            return .trailing
        }
    }
}
