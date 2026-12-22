import DesignSystem
import MinoCore
import SwiftUI

struct SettingsScreen: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Self.sectionGap) {
                SettingsSection(title: .settingsComputer) {
                    DaemonField()
                    RemoteAccessField()
                    MachineSwitches()
                }
                SectionDivider()
                SettingsSection(title: .settingsAppearance) {
                    ThemeField()
                }
                SectionDivider()
                SettingsSection(title: .settingsHelp) {
                    ActionField(
                        title: .settingsShortcuts,
                        detail: .settingsShortcutsDetail,
                        action: .settingsShow,
                    ) {
                        app.isShowingShortcuts = true
                    }
                    ActionField(
                        title: .settingsLogs,
                        detail: .settingsLogsDetail,
                        action: .settingsShowLogs,
                    ) {
                        app.showLogs()
                    }
                }
            }
            .padding(.horizontal, Layout.readingPadding)
            .padding(.vertical, Space.extraLarge)
            .frame(maxWidth: Self.contentWidth)
            .frame(maxWidth: .infinity)
        }
    }

    private static let sectionGap: CGFloat = 24
    private static let contentWidth: CGFloat = 580
}

private struct SettingsSection<Content: View>: View {
    let title: LocalizedStringResource
    @ViewBuilder let content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: Space.medium) {
            Text(title)
                .font(.mino.title.weight(.medium))
            VStack(alignment: .leading, spacing: Self.fieldGap) {
                content()
            }
        }
    }

    private static var fieldGap: CGFloat { 28 }
}

private struct SectionDivider: View {
    var body: some View {
        Rectangle()
            .fill(.mino.border)
            .frame(height: 1)
            .padding(.vertical, Space.small + 2)
    }
}

struct SettingField<Control: View>: View {
    let title: LocalizedStringResource
    var detail: String?
    var failure: String?
    @ViewBuilder let control: () -> Control

    var body: some View {
        HStack(alignment: .center, spacing: Space.medium) {
            VStack(alignment: .leading, spacing: Space.extraSmall + 2) {
                Text(title)
                    .fontWeight(.medium)
                if let detail {
                    Text(verbatim: detail)
                        .foregroundStyle(.mino.mutedForeground)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if let failure {
                    Text(verbatim: failure)
                        .foregroundStyle(.mino.destructive)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            control()
        }
    }
}

private struct ActionField: View {
    let title: LocalizedStringResource
    let detail: LocalizedStringResource
    let action: LocalizedStringResource
    let run: () -> Void

    var body: some View {
        SettingField(title: title, detail: String(localized: detail)) {
            Button(action, action: run)
                .buttonStyle(.mino(.outline))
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
        .buttonStyle(.plain)
        .onHover { isHovered = $0 }
    }

    private static let height: CGFloat = 24
}
