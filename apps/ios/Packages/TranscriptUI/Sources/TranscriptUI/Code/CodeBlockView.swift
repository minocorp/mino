import DesignSystem
import MinoCore
import SwiftUI
import UIKit

public struct CodeBlockView: View {
    let language: String?
    let lines: [CodeLine]

    public init(language: String?, lines: [CodeLine]) {
        self.language = language
        self.lines = lines
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(verbatim: language ?? "")
                    .font(.mino.footnote)
                    .foregroundStyle(.mino.mutedForeground)
                Spacer()
                CopyCodeButton(lines: lines)
            }
            .padding(.leading, Space.large)
            ScrollView(.horizontal) {
                Text(CodeText(lines: lines).attributed)
                    .font(.mino.code)
                    .lineSpacing(ReadingLine.code)
                    .fixedSize(horizontal: true, vertical: false)
                    .textSelection(.enabled)
                    .padding([.horizontal, .bottom], Space.large)
            }
            .scrollIndicators(.hidden)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.mino.card)
        .clipShape(.rect(cornerRadius: Radius.large))
        .overlay {
            RoundedRectangle(cornerRadius: Radius.large)
                .strokeBorder(.mino.border)
        }
    }
}

private struct CopyCodeButton: View {
    let lines: [CodeLine]
    @State private var copies = 0
    @State private var isCopied = false

    var body: some View {
        Button {
            UIPasteboard.general.string = lines.map(\.text).joined(separator: "\n")
            copies += 1
        } label: {
            Image(systemName: isCopied ? "checkmark" : "doc.on.doc")
                .font(.mino.footnote)
                .contentTransition(.symbolEffect(.replace))
                .foregroundStyle(.mino.mutedForeground)
                .frame(width: TouchTarget.minimum, height: TouchTarget.minimum)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(isCopied ? .codeCopied : .codeCopy))
        .sensoryFeedback(.success, trigger: copies)
        .task(id: copies) {
            guard copies > 0 else { return }
            isCopied = true
            try? await Task.sleep(for: Self.confirmation)
            isCopied = false
        }
    }

    private static let confirmation = Duration.seconds(1.5)
}
