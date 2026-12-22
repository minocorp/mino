import DesignSystem
import MinoCore
import SwiftUI

struct SidebarView: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            SidebarButton(
                symbol: "plus",
                label: .sidebarNewSession,
                isCurrent: app.route == .newSession,
            ) {
                app.show(.newSession)
            }
            .padding(.bottom, Space.extraSmall)
            SessionList()
            SidebarFooter()
        }
        .padding(.horizontal, Space.small)
        .padding(.top, Space.extraSmall)
        .padding(.bottom, Space.small)
    }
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
                    .font(.system(size: Self.symbolSize, weight: .medium))
                    .foregroundStyle(isCurrent ? Color.mino.foreground : .mino.mutedForeground)
                    .frame(width: Self.symbolBox)
                Text(label)
                    .foregroundStyle(isCurrent ? Color.mino.foreground : .mino.foreground)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, Space.small)
            .frame(height: Layout.rowHeight)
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

    private static let symbolSize: CGFloat = 13
    private static let symbolBox: CGFloat = 14
    private static let hoverOpacity = 0.55
}

struct SidebarResizeEdge: View {
    @Environment(AppModel.self) private var app
    @State private var start: CGFloat?

    var body: some View {
        Color.clear
            .frame(width: Self.grip)
            .contentShape(.rect)
            .offset(x: Self.grip / 2)
            .pointerStyle(.frameResize(position: .trailing))
            .gesture(
                DragGesture(minimumDistance: 1, coordinateSpace: .global)
                    .onChanged { drag in
                        let origin = start ?? app.sidebarWidth
                        start = origin
                        app.liveSidebarWidth = AppModel.clampedSidebarWidth(
                            origin + drag.translation.width
                        )
                    }
                    .onEnded { _ in
                        let final = app.liveSidebarWidth ?? app.sidebarWidth
                        start = nil
                        app.resizeSidebar(final)
                    }
            )
    }

    private static let grip: CGFloat = 6
}
