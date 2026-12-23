import DesignSystem
import MinoCore
import SwiftUI
import TranscriptUI

struct MarkdownSampleView: View {
    @State private var blocks: [MarkdownBlock] = []

    var body: some View {
        ScrollView {
            MarkdownBlocksView(blocks: blocks)
                .padding(Space.large)
        }
        .background(.mino.background)
        .task {
            blocks = await Self.parse(MarkdownSample.text)
        }
    }

    @concurrent
    private static func parse(_ text: String) async -> [MarkdownBlock] {
        MarkdownParser().blocks(in: text)
    }
}

#Preview {
    NavigationStack {
        MarkdownSampleView()
    }
}
