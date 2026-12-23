import DesignSystem
import SwiftUI

struct ToolChip<Icon: View>: View {
    let title: Text
    let note: Text?
    let icon: Icon

    init(title: Text, note: Text? = nil, @ViewBuilder icon: () -> Icon) {
        self.title = title
        self.note = note
        self.icon = icon()
    }

    var body: some View {
        HStack(spacing: Space.extraSmall) {
            icon
                .font(.system(.footnote))
                .foregroundStyle(.mino.mutedForeground)
            title
                .font(.mino.calloutMedium)
            note
                .font(.mino.callout)
                .foregroundStyle(.mino.mutedForeground)
            Image(systemName: "chevron.down")
                .font(.system(.caption2, weight: .semibold))
                .foregroundStyle(.mino.subtleForeground)
                .accessibilityHidden(true)
        }
        .lineLimit(1)
        .foregroundStyle(.mino.foreground)
        .padding(.horizontal, Space.small)
        .frame(minHeight: TouchTarget.minimum)
        .contentShape(.rect)
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }
}

#Preview {
    ToolChip(title: Text(verbatim: "mino")) {
        Image(systemName: "folder")
    }
}
