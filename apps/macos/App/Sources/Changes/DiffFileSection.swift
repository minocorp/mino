import DesignSystem
import MinoCore
import SwiftUI

struct DiffFileSection: View {
    let file: DiffFile
    let isOpen: Bool
    let toggle: () -> Void
    @State private var isHovered = false

    var body: some View {
        Section {
            if isOpen {
                DiffBody(file: file)
                    .padding(.bottom, Space.medium)
            }
        } header: {
            Button(action: toggle) {
                HStack(spacing: Space.small) {
                    Image(systemName: "chevron.right")
                        .font(.system(size: Self.chevron, weight: .semibold))
                        .foregroundStyle(.mino.mutedForeground)
                        .rotationEffect(.degrees(isOpen ? Self.turned : 0))
                    FileNameLabel(path: file.path)
                    LineCounts(added: file.added, removed: file.removed)
                }
                .padding(.horizontal, Space.large)
                .frame(height: Self.height)
                .background(isHovered ? Color.mino.muted : Color.mino.background)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .onHover { isHovered = $0 }
            .contextMenu {
                Button(.copyPath) {
                    Clipboard.copy(file.path)
                }
            }
        }
    }

    private static let height: CGFloat = 36
    private static let chevron: CGFloat = 10
    private static let turned = 90.0
}

private struct DiffBody: View {
    let file: DiffFile

    var body: some View {
        if file.hunks.isEmpty {
            Text(.noTextToShow)
                .foregroundStyle(.mino.mutedForeground)
                .padding(.horizontal, Space.large)
        } else {
            LazyVStack(alignment: .leading, spacing: 0) {
                ForEach(file.hunks) { hunk in
                    if hunk.hiddenBefore > 0 {
                        Rectangle()
                            .fill(.mino.muted.opacity(Self.gapOpacity))
                            .frame(height: Space.small)
                            .padding(.vertical, Space.extraSmall)
                    }
                    ForEach(hunk.lines) { line in
                        DiffLineView(line: line)
                    }
                }
            }
            .font(.mino.code)
            .textSelection(.enabled)
        }
    }

    private static let gapOpacity = 0.5
}

private struct DiffLineView: View {
    let line: DiffLine

    var body: some View {
        HStack(alignment: .top, spacing: 0) {
            Text(verbatim: number)
                .foregroundStyle(.mino.mutedForeground)
                .monospacedDigit()
                .frame(width: Self.numberWidth - Space.medium, alignment: .trailing)
                .padding(.trailing, Space.medium)
            Text(DiffText.attributed(line.spans, kind: line.kind))
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.trailing, Space.medium)
        }
        .frame(minHeight: Self.lineHeight)
        .background(fill)
        .overlay(alignment: .leading) {
            Rectangle()
                .fill(bar)
                .frame(width: 2)
        }
    }

    private var number: String {
        let shown = line.kind == .removed ? line.oldNumber : line.newNumber
        return shown.map(String.init) ?? ""
    }

    private var fill: Color {
        switch line.kind {
        case .added:
            .mino.success.opacity(Self.tint)
        case .removed:
            .mino.destructive.opacity(Self.tint)
        case .context:
            .clear
        }
    }

    private var bar: Color {
        switch line.kind {
        case .added:
            .mino.success
        case .removed:
            .mino.destructive
        case .context:
            .clear
        }
    }

    private static let numberWidth: CGFloat = 40
    private static let lineHeight: CGFloat = 20
    private static let tint = 0.1
}

enum DiffText {
    static func attributed(_ spans: [DiffSpan], kind: DiffKind) -> AttributedString {
        var text = AttributedString()
        for span in spans {
            var piece = AttributedString(span.text)
            if let role = span.role {
                piece.foregroundColor = role.token.color
            }
            if span.isChanged, kind != .context {
                piece.backgroundColor =
                    (kind == .added ? Color.mino.success : Color.mino.destructive)
                    .opacity(Self.changed)
            }
            text.append(piece)
        }
        return text
    }

    private static let changed = 0.2
}
