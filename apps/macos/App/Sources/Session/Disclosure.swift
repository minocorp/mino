import DesignSystem
import SwiftUI

struct Disclosure<Label: View, Content: View>: View {
    let key: String
    let model: SessionModel
    var isQuiet = false
    @ViewBuilder let label: () -> Label
    @ViewBuilder let content: () -> Content
    @State private var isHovered = false

    var body: some View {
        let isOpen = model.isExpanded(key)
        VStack(alignment: .leading, spacing: 0) {
            Button {
                withAnimation(.snappy(duration: Self.animation)) {
                    model.toggle(key)
                }
            } label: {
                HStack(spacing: Space.small) {
                    label()
                    Image(systemName: "chevron.right")
                        .font(.system(size: Self.chevron, weight: .semibold))
                        .foregroundStyle(.mino.mutedForeground)
                        .rotationEffect(.degrees(isOpen ? Self.turned : 0))
                        .opacity(!isQuiet || isOpen || isHovered ? 1 : 0)
                }
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .onHover { isHovered = $0 }
            if isOpen {
                content()
            }
        }
    }

    private static var chevron: CGFloat { 10 }
    private static var turned: Double { 90 }
    private static var animation: Double { 0.2 }
}

struct LineCounts: View {
    let added: UInt32
    let removed: UInt32

    var body: some View {
        HStack(spacing: Space.extraSmall + 2) {
            if added > 0 {
                Text(verbatim: "+\(added)")
                    .foregroundStyle(.mino.success)
            }
            if removed > 0 {
                Text(verbatim: "\u{2212}\(removed)")
                    .foregroundStyle(.mino.destructive)
            }
        }
        .monospacedDigit()
        .fixedSize()
    }
}

struct FileNameLabel: View {
    let path: String

    var body: some View {
        HStack(spacing: Space.small) {
            Text(verbatim: FilePath.name(path))
                .lineLimit(1)
                .layoutPriority(1)
            Text(verbatim: FilePath.folder(path))
                .foregroundStyle(.mino.mutedForeground)
                .lineLimit(1)
                .truncationMode(.head)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .help(Text(verbatim: path))
    }
}
