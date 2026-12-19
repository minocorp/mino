import DesignSystem
import MinoCore
import SwiftUI

struct SidebarView: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            SidebarHeader()
            SessionList()
            SidebarFooter()
        }
        .padding(Space.small)
    }
}

private struct SidebarHeader: View {
    var body: some View {
        HStack {
            Logo()
                .frame(height: Self.logoHeight)
                .padding(.leading, Self.logoInset)
            Spacer()
        }
        .frame(height: Self.height)
        .contentShape(.rect)
        .gesture(WindowDragGesture())
        .allowsWindowActivationEvents(true)
    }

    private static let height: CGFloat = 40
    private static let logoHeight: CGFloat = 16
    private static let logoInset: CGFloat = 80
}

private struct SidebarFooter: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        SidebarButton(
            symbol: "gearshape",
            label: .sidebarSettings,
            isCurrent: app.route == .settings,
        ) {
            app.show(.settings)
        }
        .padding(.top, Space.extraSmall)
    }
}

struct SidebarButton: View {
    let symbol: String
    let label: LocalizedStringResource
    let isCurrent: Bool
    let action: () -> Void
    @State private var isHovered = false

    var body: some View {
        Button(action: action) {
            HStack(spacing: Space.small) {
                Image(systemName: symbol)
                    .font(.system(size: Self.symbolSize))
                    .frame(width: Space.large)
                Text(label)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, Space.small)
            .frame(height: Layout.controlHeight)
            .background(fill, in: .rect(cornerRadius: Radius.medium))
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .onHover { isHovered = $0 }
    }

    private var fill: Color {
        if isCurrent {
            return .mino.sidebarAccent
        }
        return isHovered ? .mino.sidebarAccent.opacity(Self.hoverOpacity) : .clear
    }

    private static let symbolSize: CGFloat = 14
    private static let hoverOpacity = 0.6
}
