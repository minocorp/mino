import DesignSystem
import SwiftUI

struct TypographyView: View {
    private let samples = [
        FontSample(name: "headline", font: .mino.headline),
        FontSample(name: "body", font: .mino.body),
        FontSample(name: "callout", font: .mino.callout),
        FontSample(name: "footnote", font: .mino.footnote),
        FontSample(name: "caption", font: .mino.caption),
        FontSample(name: "code", font: .mino.code),
    ]

    var body: some View {
        List(samples) { sample in
            VStack(alignment: .leading, spacing: Space.extraSmall) {
                Text(verbatim: "The agent finished the change. 변경을 마쳤어요.")
                    .font(sample.font)
                Text(verbatim: sample.name)
                    .font(.mino.caption)
                    .foregroundStyle(.mino.mutedForeground)
            }
        }
        .navigationTitle(Text(verbatim: "Typography"))
    }
}

private struct FontSample: Identifiable {
    let name: String
    let font: Font

    var id: String { name }
}

#Preview {
    NavigationStack {
        TypographyView()
    }
}
