import DesignSystem
import MinoCore
import SwiftUI

struct MarkdownQuoteView: View {
    let blocks: [MarkdownBlock]

    var body: some View {
        HStack(alignment: .top, spacing: Space.medium) {
            Rectangle()
                .fill(.mino.border)
                .frame(width: 2)
            MarkdownBlocksView(blocks: blocks)
                .foregroundStyle(.mino.mutedForeground)
        }
        .fixedSize(horizontal: false, vertical: true)
    }
}
