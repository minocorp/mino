import DesignSystem
import MinoCore
import SwiftUI

struct MarkdownTableView: View {
    let alignments: [MarkdownAlignment]
    let header: [MarkdownCell]
    let rows: [MarkdownRow]
    @Environment(\.proseMargin) private var margin

    var body: some View {
        ViewThatFits(in: .horizontal) {
            TableGrid(alignments: alignments, header: header, rows: rows)
            ScrollView(.horizontal) {
                TableGrid(alignments: alignments, header: header, rows: rows)
            }
            .scrollIndicators(.hidden)
            .contentMargins(.horizontal, margin, for: .scrollContent)
            .padding(.horizontal, -margin)
        }
    }
}

extension EnvironmentValues {
    @Entry public var proseMargin: CGFloat = 0
}

private struct TableGrid: View {
    let alignments: [MarkdownAlignment]
    let header: [MarkdownCell]
    let rows: [MarkdownRow]

    var body: some View {
        Grid(alignment: .leadingFirstTextBaseline, horizontalSpacing: 0, verticalSpacing: 0) {
            TableLine(alignments: alignments, cells: header, style: .tableHeader)
                .foregroundStyle(.mino.mutedForeground)
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                Hairline()
                    .gridCellUnsizedAxes(.horizontal)
                TableLine(alignments: alignments, cells: row.cells, style: .callout)
            }
        }
    }
}

private struct TableLine: View {
    let alignments: [MarkdownAlignment]
    let cells: [MarkdownCell]
    let style: ProseStyle

    var body: some View {
        GridRow {
            ForEach(Array(cells.enumerated()), id: \.offset) { index, cell in
                CappedWidth(cap: Self.cap) {
                    ProseText(runs: cell.runs, style: style)
                        .textSelection(.enabled)
                }
                .padding(.leading, startsWithCode(cell) ? CodeChipRenderer.inset : 0)
                .padding(.vertical, Space.small + CodeChipRenderer.inset / 2)
                .padding(.trailing, index == cells.count - 1 ? 0 : Space.large)
                .gridColumnAlignment(alignment(at: index))
                .frame(
                    maxWidth: index == cells.count - 1 ? .infinity : nil,
                    alignment: Alignment(horizontal: alignment(at: index), vertical: .center),
                )
            }
        }
    }

    private func startsWithCode(_ cell: MarkdownCell) -> Bool {
        cell.runs.first?.marks.contains(.code) ?? false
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

    private static let cap: CGFloat = 200
}

private struct CappedWidth: Layout {
    let cap: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache _: inout ()) -> CGSize {
        subviews.first?.sizeThatFits(capped(proposal)) ?? .zero
    }

    func placeSubviews(
        in bounds: CGRect,
        proposal: ProposedViewSize,
        subviews: Subviews,
        cache _: inout (),
    ) {
        subviews.first?.place(at: bounds.origin, proposal: capped(proposal))
    }

    private func capped(_ proposal: ProposedViewSize) -> ProposedViewSize {
        ProposedViewSize(width: min(proposal.width ?? cap, cap), height: nil)
    }
}
