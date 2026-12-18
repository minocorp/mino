import DesignSystem
import SwiftUI
import TranscriptUI

struct StreamingView: View {
    @State private var model = StreamingModel()

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: Space.medium) {
                ForEach(model.rows) { row in
                    MarkdownBlockView(block: row.block)
                }
            }
            .scrollTargetLayout()
            .padding(Space.large)
        }
        .defaultScrollAnchor(.bottom)
        .background(.mino.background)
        .toolbar {
            Button {
                model.restart()
            } label: {
                Text(verbatim: "Restart")
            }
        }
        .task(id: model.generation) {
            await model.stream()
        }
    }
}

#Preview {
    NavigationStack {
        StreamingView()
    }
}
