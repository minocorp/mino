import DesignSystem
import MinoCore
import SwiftUI

struct SidePanel: View {
    let model: SessionModel
    let available: CGFloat
    let isMaximized: Bool
    @Environment(AppModel.self) private var app

    var body: some View {
        let panel = model.panel
        let width = app.panels.resolvedWidth(available: available)
        ZStack {
            ForEach(Array(panel.tabs.enumerated()), id: \.element.key) { index, tab in
                let isVisible = index == panel.active
                PanelPage(model: model, tab: tab, isVisible: isVisible)
                    .opacity(isVisible ? 1 : 0)
                    .allowsHitTesting(isVisible)
                    .accessibilityHidden(!isVisible)
            }
        }
        .frame(maxWidth: isMaximized ? .infinity : nil, maxHeight: .infinity)
        .frame(width: isMaximized ? nil : width)
        .overlay(alignment: .leading) {
            if !isMaximized {
                PanelEdge(width: width) { next in
                    app.panels.liveWidth = next
                } finish: {
                    app.panels.finishResize(app.panels.resolvedWidth(available: available))
                }
            }
        }
        .task(id: model.isOffline) {
            guard !model.isOffline else { return }
            await model.syncTerminals()
        }
    }
}

private struct PanelPage: View {
    let model: SessionModel
    let tab: PanelTab
    let isVisible: Bool

    var body: some View {
        switch tab {
        case .changes(let turn, let path):
            ChangesView(model: model, turn: turn, path: path, isVisible: isVisible)
        case .terminal(let id, _):
            TerminalPane(model: model, id: id, isVisible: isVisible)
                .padding(.vertical, Space.small)
                .padding(.leading, Space.medium)
        }
    }
}

private struct PanelEdge: View {
    let width: CGFloat
    let resize: (CGFloat) -> Void
    let finish: () -> Void
    @State private var start: CGFloat?

    var body: some View {
        ZStack {
            Color.clear
                .frame(width: Self.grip)
                .contentShape(.rect)
            Rectangle()
                .fill(.mino.border)
                .frame(width: 1)
        }
        .offset(x: -Self.grip / 2)
        .pointerStyle(.frameResize(position: .leading))
        .gesture(
            DragGesture(minimumDistance: 1, coordinateSpace: .global)
                .onChanged { drag in
                    let origin = start ?? width
                    start = origin
                    resize(origin - drag.translation.width)
                }
                .onEnded { _ in
                    start = nil
                    finish()
                }
        )
    }

    private static let grip: CGFloat = 8
}
