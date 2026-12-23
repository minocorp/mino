import DesignSystem
import MinoCore
import SwiftUI

public struct MarkdownBlocksView: View {
    private let blocks: [MarkdownBlock]
    private let spacing: CGFloat

    public init(blocks: [MarkdownBlock], spacing: CGFloat = Space.large) {
        self.blocks = blocks
        self.spacing = spacing
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: spacing) {
            ForEach(Array(blocks.enumerated()), id: \.offset) { _, block in
                MarkdownBlockView(block: block)
            }
        }
    }
}
