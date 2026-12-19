import DesignSystem
import MinoCore
import SwiftUI

struct SettingsScreen: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        VStack(spacing: 0) {
            ScreenHeader {
                Text(.settingsTitle)
                    .fontWeight(.medium)
            }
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
                .padding(.vertical, Space.large + Space.extraSmall)
                .frame(maxWidth: Layout.readingWidth)
                .frame(maxWidth: .infinity)
            }
        }
    }

    private static let sectionGap: CGFloat = 24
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
    private static let chevron: CGFloat = 10
    private static let fill = 0.3

    var body: some View {
        SettingField(title: .settingsTheme) {
            Menu {
                Picker(selection: $theme) {
                    ForEach(Theme.allCases, id: \.self) { theme in
                        Text(theme.label)
                            .tag(theme)
                    }
                } label: {
                    Text(.settingsTheme)
                }
                .pickerStyle(.inline)
            } label: {
                HStack(spacing: Space.large) {
                    ZStack(alignment: .leading) {
                        ForEach(Theme.allCases) { option in
                            Text(option.label)
                                .opacity(option == theme ? 1 : 0)
                        }
                    }
                    Image(systemName: "chevron.down")
                        .font(.system(size: Self.chevron, weight: .semibold))
                        .foregroundStyle(.mino.mutedForeground)
                }
                .padding(.horizontal, Space.medium)
                .frame(height: Layout.controlHeight)
                .background(.mino.input.opacity(Self.fill), in: .rect(cornerRadius: Radius.medium))
                .overlay {
                    RoundedRectangle(cornerRadius: Radius.medium)
                        .strokeBorder(.mino.input)
                }
                .contentShape(.rect(cornerRadius: Radius.medium))
            }
            .menuStyle(.button)
            .buttonStyle(.plain)
            .menuIndicator(.hidden)
            .fixedSize()
        }
    }
}
