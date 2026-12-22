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
        .padding(.top, 2)
        .padding(.bottom, Space.small)
    }
}

private struct SidebarFooter: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        SidebarButton(
            symbol: "gearshape",
            label: .sidebarSettings,
            isCurrent: app.settingsTab != nil,
        ) {
            app.openSettings(.computer)
        }
        .padding(.top, Space.extraSmall)
    }
}

struct SidebarButton: View {
    let symbol: String
    let label: LocalizedStringResource
    let isCurrent: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: Space.small) {
                Image(systemName: symbol)
                    .font(.system(size: Self.symbolSize))
                    .foregroundStyle(isCurrent ? Color.mino.foreground : .mino.mutedForeground)
                    .frame(width: Self.symbolBox)
                Text(label)
                    .foregroundStyle(.mino.foreground)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, Space.small)
            .frame(height: Layout.rowHeight)
        }
        .buttonStyle(
            .surface(isSelected: isCurrent, cornerRadius: Radius.medium, fill: .mino.sidebarAccent)
        )
    }

    private static let symbolSize: CGFloat = 13.5
    private static let symbolBox: CGFloat = 15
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
