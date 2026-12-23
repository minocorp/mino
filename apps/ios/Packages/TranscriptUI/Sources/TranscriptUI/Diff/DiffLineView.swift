import DesignSystem
import MinoCore
import SwiftUI

public struct DiffLineView: View {
    let line: DiffLine

    public init(line: DiffLine) {
        self.line = line
    }

    public var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: Space.small) {
            Text(verbatim: number)
                .monospacedDigit()
                .foregroundStyle(.mino.mutedForeground)
                .frame(minWidth: Space.section, alignment: .trailing)
                .padding(.leading, Space.extraSmall)
            HStack(alignment: .firstTextBaseline, spacing: 0) {
                Text(verbatim: indent)
                    .fixedSize()
                Text(attributed)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .font(.mino.code)
        .padding(.vertical, Self.leading)
        .padding(.trailing, Space.medium)
        .background(tone.opacity(Self.lineFill))
        .overlay(alignment: .leading) {
            Rectangle()
                .fill(tone)
                .frame(width: Self.edge)
        }
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }

    private var number: String {
        (line.newNumber ?? line.oldNumber).map(String.init) ?? ""
    }

    private var indent: String {
        guard let first = line.spans.first(where: { !$0.text.isBlank }) else { return "" }
        let before = line.spans.prefix { $0.text.isBlank }.map(\.text).joined()
        return before + first.text.prefix(while: \.isWhitespace)
    }

    private var tone: Color {
        switch line.kind {
        case .context:
            .clear
        case .added:
            .mino.success
        case .removed:
            .mino.destructive
        }
    }

    private var attributed: AttributedString {
        var text = AttributedString()
        var hidden = indent.count
        for span in line.spans {
            let skipped = min(hidden, span.text.count)
            hidden -= skipped
            var piece = AttributedString(String(span.text.dropFirst(skipped)))
            piece.foregroundColor = span.role?.color ?? .mino.foreground
            if span.isChanged {
                piece.backgroundColor = tone.opacity(Self.changeFill)
            }
            text.append(piece)
        }
        return text
    }

    private static let lineFill = 0.1
    private static let changeFill = 0.22
    private static let edge: CGFloat = 2
    private static let leading: CGFloat = 3
}

extension String {
    var isBlank: Bool {
        allSatisfy(\.isWhitespace)
    }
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
