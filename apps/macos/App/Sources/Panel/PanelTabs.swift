import DesignSystem
import MinoCore
import SwiftUI

struct PanelTabs: View {
    let model: SessionModel
    let panel: SessionPanel
    @Environment(AppModel.self) private var app
    @State private var tabsWidth: CGFloat = 0

    var body: some View {
        HStack(spacing: Space.extraSmall) {
            ScrollView(.horizontal) {
                HStack(spacing: 2) {
                    ForEach(Array(panel.tabs.enumerated()), id: \.element.key) { index, tab in
                        PanelTabButton(tab: tab, isActive: index == panel.active) {
                            model.pickTab(index)
                        } close: {
                            model.closeTab(index)
                        }
                    }
                }
                .onGeometryChange(for: CGFloat.self) {
                    $0.size.width
                } action: {
                    tabsWidth = $0
                }
            }
            .scrollIndicators(.never)
            .frame(maxWidth: tabsWidth)
            .layoutPriority(1)
            NewTabMenu(model: model, hasChanges: panel.hasChanges)
            Spacer(minLength: 0)
            IconButton(
                symbol: app.isPanelMaximized
                    ? "arrow.down.right.and.arrow.up.left"
                    : "arrow.up.left.and.arrow.down.right",
                label: app.isPanelMaximized ? .panelRestore : .panelMaximize,
            ) {
                app.togglePanelMaximized()
            }
            IconButton(symbol: "sidebar.right", label: .menuHidePanel) {
                model.togglePanel()
            }
        }
        .padding(.leading, Space.small)
        .padding(.trailing, Space.extraSmall)
        .frame(height: Layout.topBarHeight)
        .background { WindowDragArea() }
    }
}

private struct PanelTabButton: View {
    let tab: PanelTab
    let isActive: Bool
    let pick: () -> Void
    let close: () -> Void
    @State private var isHovered = false

    var body: some View {
        HStack(spacing: 2) {
            Button(action: pick) {
                HStack(spacing: Space.extraSmall + 1) {
                    Image(systemName: tab.symbol)
                        .font(.system(size: Self.symbolSize))
                    Text(tab.label)
                        .font(.mino.caption.weight(isActive ? .medium : .regular))
                        .lineLimit(1)
                }
                .padding(.leading, Space.small)
                .padding(.trailing, 2)
                .frame(maxHeight: .infinity)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(isActive ? .isSelected : [])
            IconButton(symbol: "xmark", label: .panelClose(tab.title), side: Self.closeSide) {
                close()
            }
            .opacity(isActive || isHovered ? 1 : 0)
            .padding(.trailing, 3)
        }
        .frame(height: Self.height)
        .foregroundStyle(isActive || isHovered ? Color.mino.foreground : .mino.mutedForeground)
        .background(background, in: .rect(cornerRadius: Radius.medium))
        .fixedSize()
        .onHover { isHovered = $0 }
        .contextMenu {
            Button(.panelClose(tab.title), action: close)
        }
    }

    private var background: Color {
        if isActive {
            return .mino.sidebarAccent
        }
        return isHovered ? .mino.sidebarAccent.opacity(Self.hoverOpacity) : .clear
    }

    private static let height: CGFloat = 26
    private static let closeSide: CGFloat = 18
    private static let symbolSize: CGFloat = 11
    private static let hoverOpacity = 0.55
}

private struct NewTabMenu: View {
    let model: SessionModel
    let hasChanges: Bool

    var body: some View {
        Menu {
            Group {
                Button(.panelChanges, systemImage: PanelTab.allChanges.symbol) {
                    model.showAllChanges()
                }
                .disabled(hasChanges)
                Button(.menuNewTerminal, systemImage: PanelTab.terminalSymbol) {
                    model.openTerminal()
                }
                .keyboardShortcut("t")
                .disabled(model.isOffline)
            }
            .labelStyle(.titleAndIcon)
            .tint(nil)
        } label: {
            Image(systemName: "plus")
                .font(.system(size: Self.symbolSize))
                .frame(width: Self.side, height: Self.side)
        }
        .menuStyle(.button)
        .buttonStyle(.mino(.ghost, size: .icon, contour: .circle))
        .menuIndicator(.hidden)
        .fixedSize()
        .foregroundStyle(.mino.mutedForeground)
        .help(Text(.panelNewTab))
        .accessibilityLabel(Text(.panelNewTab))
    }

    private static let side: CGFloat = 24
    private static let symbolSize: CGFloat = 12
}

extension PanelTab {
    static let terminalSymbol = "apple.terminal"

    var symbol: String {
        switch self {
        case .changes:
            "plus.forwardslash.minus"
        case .terminal:
            Self.terminalSymbol
        }
    }

    var label: LocalizedStringResource {
        switch self {
        case .changes:
            .panelChanges
        case .terminal(_, let number):
            .panelTerminal(Int(number))
        }
    }

    var title: String {
        String(localized: label)
    }
}
