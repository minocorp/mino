import DesignSystem
import MinoCore
import SwiftUI

public struct CodeBlockView: View {
    let language: String?
    let lines: [CodeLine]

    public init(language: String?, lines: [CodeLine]) {
        self.language = language
        self.lines = lines
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: Space.small) {
            if let language {
                Text(verbatim: language)
                    .font(.mino.caption)
                    .foregroundStyle(.mino.mutedForeground)
            }
            ScrollView(.horizontal) {
                Text(CodeText(lines: lines).attributed)
                    .font(.mino.code)
                    .fixedSize(horizontal: true, vertical: false)
                    .textSelection(.enabled)
            }
            .scrollIndicators(.hidden)
        }
        .padding(Space.medium)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.mino.card, in: .rect(cornerRadius: Radius.large))
        .overlay {
            RoundedRectangle(cornerRadius: Radius.large)
                .strokeBorder(.mino.border)
        }
    }
}
