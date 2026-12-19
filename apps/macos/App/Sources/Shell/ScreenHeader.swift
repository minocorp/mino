import DesignSystem
import SwiftUI

struct ScreenHeader<Content: View>: View {
    @Environment(AppModel.self) private var app
    @ViewBuilder let content: Content

    var body: some View {
        HStack(spacing: Space.small) {
            if !app.isSidebarShown {
                IconButton(symbol: "sidebar.left", label: .menuShowSidebar) {
                    app.toggleSidebar()
                }
                .padding(.leading, Layout.lightsClearance)
            }
            content
        }
        .padding(.horizontal, Layout.headerPadding)
        .frame(height: Layout.headerHeight)
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(.rect)
        .gesture(WindowDragGesture())
        .allowsWindowActivationEvents(true)
    }
}

extension ScreenHeader where Content == EmptyView {
    init() {
        content = EmptyView()
    }
}
