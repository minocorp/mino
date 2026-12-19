import DesignSystem
import MinoCore
import SwiftUI

public struct DiffLineView: View {
    let line: DiffLine

    public init(line: DiffLine) {
        self.line = line
    }

    public var body: some View {
        HStack(alignment: .top, spacing: 0) {
            LineNumber(number: line.oldNumber)
            LineNumber(number: line.newNumber)
            Text(verbatim: sign)
                .foregroundStyle(.mino.mutedForeground)
                .frame(width: Space.large)
            Text(attributed)
        }
        .font(.mino.code)
        .padding(.trailing, Space.medium)
        .background(tint)
    }

    private var sign: String {
        switch line.kind {
        case .context:
            " "
        case .added:
            "+"
        case .removed:
            "−"
        }
    }

    private var tint: Color {
        switch line.kind {
        case .context:
            .clear
        case .added:
            .mino.syntaxInserted.opacity(Self.lineTint)
        case .removed:
            .mino.syntaxDeleted.opacity(Self.lineTint)
        }
    }

    private var attributed: AttributedString {
        var text = AttributedString()
        let strong = line.kind == .added ? Color.mino.syntaxInserted : Color.mino.syntaxDeleted
        for span in line.spans {
            var piece = AttributedString(span.text)
            piece.foregroundColor = span.role?.color ?? .mino.foreground
            if span.isChanged {
                piece.backgroundColor = strong.opacity(Self.changeTint)
            }
            text.append(piece)
        }
        return text
    }

    private static let lineTint = 0.12
    private static let changeTint = 0.3
}

private struct LineNumber: View {
    let number: UInt32?

    var body: some View {
        Text(verbatim: number.map(String.init) ?? "")
            .monospacedDigit()
            .foregroundStyle(.mino.mutedForeground)
            .frame(width: Self.width, alignment: .trailing)
            .padding(.trailing, Space.extraSmall)
    }

    private static let width = Space.section + Space.small
}

#Preview {
    VStack(alignment: .leading, spacing: 0) {
        DiffLineView(
            line: DiffLine(
                kind: .removed,
                oldNumber: 14,
                newNumber: nil,
                spans: [DiffSpan(text: "    Redirect::to(target)", role: nil, isChanged: false)],
            )
        )
        DiffLineView(
            line: DiffLine(
                kind: .added,
                oldNumber: nil,
                newNumber: 14,
                spans: [
                    DiffSpan(text: "    Redirect::to(", role: nil, isChanged: false),
                    DiffSpan(text: "url.as_str()", role: nil, isChanged: true),
                    DiffSpan(text: ")", role: nil, isChanged: false),
                ],
            )
        )
    }
}
