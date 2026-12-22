import DesignSystem
import MinoCore
import SwiftUI
import UniformTypeIdentifiers

struct ComposerToolbar: View {
    let setup: ComposerSetup
    let canSend: Bool
    let state: ComposerState
    let text: String
    let write: (Writing) -> Void

    var body: some View {
        HStack(spacing: Space.extraSmall) {
            if setup.isMessage {
                let commands =
                    setup.catalogs.first { $0.agent == setup.choice?.agent }?.commands ?? []
                PlusMenu(
                    canUpload: true,
                    canMention: setup.root != nil,
                    canCommand: !commands.isEmpty,
                    key: setup.key,
                    host: setup.host,
                ) { kind in
                    let writing = Writing(text: text, caret: state.caret)
                    write(
                        kind == .mention
                            ? Triggers.beginMention(writing) : Triggers.beginCommand(writing)
                    )
                }
                if !setup.catalogs.isEmpty {
                    ModelMenu(catalogs: setup.catalogs, choice: setup.choice, choose: setup.choose)
                }
            } else if setup.questionOptionCount > 0 {
                Text(.questionKeyHint(setup.questionOptionCount))
                    .font(.mino.caption)
                    .foregroundStyle(.mino.mutedForeground)
                    .padding(.leading, Space.extraSmall)
            }
            Spacer(minLength: Space.extraSmall)
            SendButton(
                canSend: canSend,
                isBusy: setup.isBusy,
                send: setup.submit,
                stop: setup.stop,
            )
        }
        .padding(.horizontal, Space.small)
        .frame(height: Self.height)
    }

    private static let height: CGFloat = 38
}

struct SendButton: View {
    let canSend: Bool
    let isBusy: Bool
    let send: () -> Void
    let stop: (() -> Void)?

    var body: some View {
        if let stop, !canSend {
            Button(action: stop) {
                Image(systemName: "stop.fill")
                    .font(.system(size: Self.stopSize))
                    .frame(width: Self.side, height: Self.side)
            }
            .buttonStyle(.mino(.inverted, size: .icon, contour: .circle))
            .help(Text(.composerStop))
            .accessibilityLabel(Text(.composerStop))
        } else {
            Button(action: send) {
                Group {
                    if isBusy {
                        Spinner(side: Self.spinnerSide)
                    } else {
                        Image(systemName: "arrow.up")
                            .font(.system(size: Self.arrowSize, weight: .semibold))
                    }
                }
                .frame(width: Self.side, height: Self.side)
                .foregroundStyle(canSend ? Color.mino.background : .mino.mutedForeground)
                .background(canSend ? Color.mino.foreground : .mino.muted, in: .circle)
                .contentShape(.circle)
            }
            .buttonStyle(.flat)
            .disabled(!canSend)
            .help(Text(.composerSend))
            .accessibilityLabel(Text(.composerSend))
        }
    }

    private static let side: CGFloat = 28
    private static let stopSize: CGFloat = 9.5
    private static let arrowSize: CGFloat = 12.5
    private static let spinnerSide: CGFloat = 12
}

private enum PlusKind {
    case mention
    case command
}

private struct PlusMenu: View {
    let canUpload: Bool
    let canMention: Bool
    let canCommand: Bool
    let key: String
    let host: ComputerID
    let begin: (PlusKind) -> Void
    @Environment(AppModel.self) private var app

    var body: some View {
        MenuTrigger(
            id: "composer-plus-\(key)",
            placement: .aboveLeading,
            contour: .circle,
            help: .composerAdd,
        ) { isOpen in
            Image(systemName: "plus")
                .font(.system(size: Self.symbolSize, weight: .medium))
                .foregroundStyle(isOpen ? Color.mino.foreground : .mino.mutedForeground)
                .frame(width: Self.side, height: Self.side)
        } content: {
            VStack(alignment: .leading, spacing: 1) {
                if canUpload {
                    MenuItemButton(title: String(localized: .composerUpload)) {
                        pickFiles()
                    } icon: {
                        Image(systemName: "paperclip")
                            .font(.system(size: Self.itemSymbol))
                            .foregroundStyle(.mino.mutedForeground)
                            .frame(width: Self.iconBox)
                    }
                }
                if canMention {
                    MenuItemButton(title: String(localized: .composerMention)) {
                        begin(.mention)
                    } icon: {
                        Image(systemName: "doc")
                            .font(.system(size: Self.itemSymbol))
                            .foregroundStyle(.mino.mutedForeground)
                            .frame(width: Self.iconBox)
                    }
                }
                if canCommand {
                    MenuItemButton(title: String(localized: .composerCommand)) {
                        begin(.command)
                    } icon: {
                        Image(systemName: "command.square")
                            .font(.system(size: Self.itemSymbol))
                            .foregroundStyle(.mino.mutedForeground)
                            .frame(width: Self.iconBox)
                    }
                }
            }
            .frame(width: Self.menuWidth)
        }
    }

    private func pickFiles() {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.canChooseDirectories = false
        panel.canChooseFiles = true
        guard panel.runModal() == .OK else { return }
        app.attach(.urls(panel.urls), to: key, host: host)
    }

    private static let side: CGFloat = 28
    private static let symbolSize: CGFloat = 13.5
    private static let itemSymbol: CGFloat = 12
    private static let iconBox: CGFloat = 16
    private static let menuWidth: CGFloat = 204
}

struct SuggestionList: View {
    let suggestions: [Suggestion]
    let active: Int
    let pick: (Suggestion) -> Void

    var body: some View {
        ScrollViewReader { reader in
            ScrollView {
                VStack(spacing: 0) {
                    ForEach(numbered, id: \.1.id) { index, suggestion in
                        SuggestionRow(suggestion: suggestion, isActive: index == active) {
                            pick(suggestion)
                        }
                        .id(index)
                    }
                }
                .padding(Space.extraSmall)
            }
            .onChange(of: active) { reader.scrollTo(active) }
        }
        .frame(maxHeight: Self.maxHeight)
        .fixedSize(horizontal: false, vertical: true)
        .background(.mino.popover, in: .rect(cornerRadius: Layout.insetCorner))
        .overlay {
            RoundedRectangle(cornerRadius: Layout.insetCorner)
                .strokeBorder(.mino.border)
        }
        .shadow(
            color: .black.opacity(Self.shadowOpacity),
            radius: Self.shadowRadius,
            y: Self.shadowDrop,
        )
    }

    private var numbered: [(Int, Suggestion)] {
        Array(suggestions.enumerated())
    }

    private static let maxHeight: CGFloat = 200
    private static let shadowOpacity = 0.2
    private static let shadowRadius: CGFloat = 14
    private static let shadowDrop: CGFloat = 5
}

private struct SuggestionRow: View {
    let suggestion: Suggestion
    let isActive: Bool
    let pick: () -> Void

    var body: some View {
        Button(action: pick) {
            HStack(spacing: Space.small) {
                if suggestion.kind != .command {
                    Image(systemName: suggestion.kind == .folder ? "folder" : "doc")
                        .foregroundStyle(.mino.mutedForeground)
                        .frame(width: Self.icon)
                }
                Text(verbatim: suggestion.label)
                    .lineLimit(1)
                Text(verbatim: suggestion.note)
                    .foregroundStyle(.mino.mutedForeground)
                    .lineLimit(1)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, Space.small)
            .frame(height: Self.height)
        }
        .buttonStyle(
            .surface(isSelected: isActive, cornerRadius: Radius.medium, fill: .mino.accent)
        )
    }

    private static let height: CGFloat = 30
    private static let icon: CGFloat = 16
}
