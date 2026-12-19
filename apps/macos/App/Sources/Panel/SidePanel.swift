import DesignSystem
import MinoCore
import SwiftUI

struct SidePanel: View {
    let model: SessionModel
    let available: CGFloat
    @Environment(AppModel.self) private var app
    @State private var dragged: CGFloat?

    var body: some View {
        let panel = model.panel
        VStack(spacing: 0) {
            PanelTabs(model: model, panel: panel)
            ZStack {
                ForEach(Array(panel.tabs.enumerated()), id: \.element.key) { index, tab in
                    let isVisible = index == panel.active
                    PanelPage(model: model, tab: tab, isVisible: isVisible)
                        .opacity(isVisible ? 1 : 0)
                        .allowsHitTesting(isVisible)
                        .accessibilityHidden(!isVisible)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .overlay(alignment: .top) {
                Rectangle()
                    .fill(.mino.border)
                    .frame(height: 1)
            }
        }
        .frame(width: width)
        .overlay(alignment: .leading) {
            PanelEdge(width: width) { next in
                dragged = next
            } finish: {
                app.panels.resize(width)
                dragged = nil
            }
        }
        .task(id: model.isOffline) {
            guard !model.isOffline else { return }
            await model.syncTerminals()
        }
    }

    private var width: CGFloat {
        let widest = max(
            Self.minimumWidth,
            min(available * Self.maximumShare, available - Self.conversationWidth),
        )
        return min(max(dragged ?? app.panels.width, Self.minimumWidth), widest).rounded()
    }

    private static let minimumWidth: CGFloat = 320
    private static let conversationWidth: CGFloat = 420
    private static let maximumShare: CGFloat = 0.7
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
