import DesignSystem
import MinoCore
import SwiftUI

enum SettingsTab: String, CaseIterable, Identifiable {
    case computer
    case appearance
    case shortcuts

    var id: Self {
        self
    }

    var label: LocalizedStringResource {
        switch self {
        case .computer:
            .settingsTabComputer
        case .appearance:
            .settingsAppearance
        case .shortcuts:
            .settingsShortcuts
        }
    }

    var heading: LocalizedStringResource {
        switch self {
        case .computer:
            .settingsComputer
        case .appearance:
            .settingsAppearance
        case .shortcuts:
            .shortcutsTitle
        }
    }
}

struct SettingsModal: View {
    let initialTab: SettingsTab
    @Environment(AppModel.self) private var app
    @State private var tab: SettingsTab = .computer

    var body: some View {
        ZStack {
            Color.black.opacity(Self.scrimOpacity)
                .ignoresSafeArea()
                .onTapGesture { app.settingsTab = nil }
            HStack(spacing: 0) {
                SettingsNav(selected: $tab)
                Rectangle()
                    .fill(.mino.border)
                    .frame(width: 1)
                SettingsPane(tab: tab) {
                    app.settingsTab = nil
                }
            }
            .frame(maxWidth: Self.maxWidth, maxHeight: Self.maxHeight)
            .background(.mino.popover, in: .rect(cornerRadius: Self.cornerRadius))
            .overlay {
                RoundedRectangle(cornerRadius: Self.cornerRadius)
                    .strokeBorder(.mino.border)
            }
            .shadow(
                color: .black.opacity(Self.shadowOpacity),
                radius: Self.shadowRadius,
                y: Self.shadowDrop,
            )
            .padding(Space.extraLarge)
        }
        .onAppear { tab = initialTab }
        .onChange(of: initialTab) { tab = initialTab }
        .onExitCommand { app.settingsTab = nil }
    }

    private static let maxWidth: CGFloat = 640
    private static let maxHeight: CGFloat = 440
    private static let cornerRadius: CGFloat = 12
    private static let scrimOpacity = 0.45
    private static let shadowOpacity = 0.34
    private static let shadowRadius: CGFloat = 28
    private static let shadowDrop: CGFloat = 12
}

private struct SettingsNav: View {
    @Binding var selected: SettingsTab

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(.settingsTitle)
                .font(.mino.caption.weight(.medium))
                .foregroundStyle(.mino.mutedForeground)
                .padding(.horizontal, Space.small)
                .padding(.bottom, Space.small)
            ForEach(SettingsTab.allCases) { item in
                Button {
                    selected = item
                } label: {
                    Text(item.label)
                        .fontWeight(selected == item ? .medium : .regular)
                        .foregroundStyle(
                            selected == item ? Color.mino.foreground : .mino.mutedForeground
                        )
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, Space.small)
                        .frame(height: Layout.rowHeight)
                }
                .buttonStyle(
                    .surface(
                        isSelected: selected == item,
                        cornerRadius: Radius.medium,
                        fill: .mino.sidebarAccent,
                    )
                )
            }
            Spacer(minLength: 0)
        }
        .padding(Space.medium)
        .frame(width: Self.width)
        .frame(maxHeight: .infinity)
        .background(.mino.sidebar)
    }

    private static let width: CGFloat = 164
}

private struct SettingsPane: View {
    let tab: SettingsTab
    let close: () -> Void
    @Environment(AppModel.self) private var app

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(tab.heading)
                    .font(.mino.title.weight(.medium))
                Spacer(minLength: Space.small)
                IconButton(symbol: "xmark", label: .shortcutsDone, action: close)
                    .keyboardShortcut(.cancelAction)
            }
            .padding(.horizontal, Space.extraLarge)
            .padding(.top, Space.large)
            .padding(.bottom, Space.medium)
            ScrollView {
                VStack(alignment: .leading, spacing: Self.fieldGap) {
                    switch tab {
                    case .computer:
                        DaemonField()
                        RemoteAccessField()
                        MachineSwitches()
                        SettingField(
                            title: .settingsLogs,
                            detail: String(localized: .settingsLogsDetail),
                        ) {
                            Button(.settingsShowLogs) {
                                app.showLogs()
                            }
                            .buttonStyle(.mino(.outline))
                        }
                    case .appearance:
                        ThemeField()
                    case .shortcuts:
                        ShortcutsList()
                    }
                }
                .padding(.horizontal, Space.extraLarge)
                .padding(.bottom, Space.extraLarge)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private static let fieldGap: CGFloat = 22
}

struct SettingField<Control: View>: View {
    let title: LocalizedStringResource
    var detail: String?
    var failure: String?
    @ViewBuilder let control: () -> Control

    var body: some View {
        HStack(alignment: .center, spacing: Space.medium) {
            VStack(alignment: .leading, spacing: Space.extraSmall) {
                Text(title)
                    .fontWeight(.medium)
                if let detail {
                    Text(verbatim: detail)
                        .font(.mino.caption)
                        .foregroundStyle(.mino.mutedForeground)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if let failure {
                    Text(verbatim: failure)
                        .font(.mino.caption)
                        .foregroundStyle(.mino.destructive)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            control()
        }
    }
}

private struct ThemeField: View {
    @AppStorage(Theme.key) private var theme = Theme.system

    var body: some View {
        SettingField(title: .settingsTheme) {
            HStack(spacing: 2) {
                ForEach(Theme.allCases) { option in
                    ThemeSegment(option: option, isSelected: option == theme) {
                        theme = option
                    }
                }
            }
            .padding(Self.trackInset)
            .background(.mino.muted, in: .rect(cornerRadius: Radius.medium))
            .overlay {
                RoundedRectangle(cornerRadius: Radius.medium)
                    .strokeBorder(.mino.border)
            }
        }
    }

    private static let trackInset: CGFloat = 2
}

private struct ThemeSegment: View {
    let option: Theme
    let isSelected: Bool
    let choose: () -> Void
    @State private var isHovered = false

    var body: some View {
        Button(action: choose) {
            Text(option.shortLabel)
                .font(.mino.caption.weight(isSelected ? .medium : .regular))
                .foregroundStyle(
                    isSelected || isHovered ? Color.mino.foreground : .mino.mutedForeground
                )
                .padding(.horizontal, Space.medium)
                .frame(height: Self.height)
                .background(
                    isSelected ? Color.mino.background : .clear,
                    in: .rect(cornerRadius: Radius.small),
                )
                .contentShape(.rect)
        }
        .buttonStyle(.flat)
        .onHover { isHovered = $0 }
    }

    private static let height: CGFloat = 24
}

private struct ShortcutsList: View {
    var body: some View {
        VStack(spacing: 0) {
            ForEach(Self.rows, id: \.keys) { row in
                HStack {
                    Text(row.label)
                    Spacer(minLength: Space.large)
                    HStack(spacing: Space.extraSmall) {
                        ForEach(row.keys, id: \.self) { key in
                            Kbd(keys: key)
                        }
                    }
                }
                .frame(height: Self.rowHeight)
            }
        }
    }

    private struct Row {
        let label: LocalizedStringResource
        let keys: [String]
    }

    private static let rows = [
        Row(label: .shortcutNewSession, keys: ["⌘", "N"]),
        Row(label: .shortcutSearch, keys: ["⌘", "K"]),
        Row(label: .shortcutMove, keys: ["↑", "↓"]),
        Row(label: .shortcutSidebar, keys: ["⌘", "B"]),
        Row(label: .shortcutBack, keys: ["⌘", "["]),
        Row(label: .shortcutForward, keys: ["⌘", "]"]),
        Row(label: .shortcutPanel, keys: ["⌘", "J"]),
        Row(label: .shortcutTerminal, keys: ["⌘", "T"]),
        Row(label: .sidebarAddProject, keys: ["⇧", "⌘", "O"]),
        Row(label: .shortcutSend, keys: ["↩"]),
        Row(label: .shortcutNewLine, keys: ["⇧", "↩"]),
        Row(label: .shortcutStop, keys: ["⌘", "."]),
        Row(label: .shortcutSettings, keys: ["⌘", ","]),
        Row(label: .shortcutShortcuts, keys: ["⌘", "/"]),
    ]
    private static let rowHeight: CGFloat = 32
}
