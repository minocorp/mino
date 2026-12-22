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

    private static let height: CGFloat = 36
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
                    .foregroundStyle(.mino.background)
                    .background(.mino.foreground, in: .circle)
                    .contentShape(.circle)
            }
            .buttonStyle(.plain)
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
            .buttonStyle(.plain)
            .disabled(!canSend)
            .help(Text(.composerSend))
            .accessibilityLabel(Text(.composerSend))
        }
    }

    private static let side: CGFloat = 26
    private static let stopSize: CGFloat = 9
    private static let arrowSize: CGFloat = 12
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
        Menu {
            Group {
                if canUpload {
                    Button(.composerUpload, systemImage: "paperclip") {
                        pickFiles()
                    }
                }
                if canMention {
                    Button(.composerMention, systemImage: "doc") {
                        begin(.mention)
                    }
                }
                if canCommand {
                    Button(.composerCommand, systemImage: "command.square") {
                        begin(.command)
                    }
                }
            }
            .labelStyle(.titleAndIcon)
            .tint(nil)
        } label: {
            Image(systemName: "plus")
                .font(.system(size: Self.symbolSize, weight: .medium))
                .frame(width: Layout.iconButton, height: Layout.iconButton)
        }
        .menuStyle(.button)
        .buttonStyle(.mino(.ghost, size: .icon, contour: .circle))
        .menuIndicator(.hidden)
        .foregroundStyle(.mino.mutedForeground)
        .fixedSize()
        .help(Text(.composerAdd))
        .accessibilityLabel(Text(.composerAdd))
    }

    private func pickFiles() {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.canChooseDirectories = false
        panel.canChooseFiles = true
        guard panel.runModal() == .OK else { return }
        app.attach(.urls(panel.urls), to: key, host: host)
    }

    private static let symbolSize: CGFloat = 13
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
    private static let shadowOpacity = 0.16
    private static let shadowRadius: CGFloat = 12
    private static let shadowDrop: CGFloat = 4
}

private struct SuggestionRow: View {
    let suggestion: Suggestion
    let isActive: Bool
    let pick: () -> Void
    @State private var isHovered = false

    var body: some View {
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
        .background(fill, in: .rect(cornerRadius: Radius.medium))
        .contentShape(.rect)
        .onTapGesture(perform: pick)
        .onHover { isHovered = $0 }
    }

    private var fill: Color {
        if isActive {
            return .mino.accent
        }
        return isHovered ? .mino.accent.opacity(Self.hoverOpacity) : .clear
    }

    private static let height: CGFloat = 30
    private static let icon: CGFloat = 16
    private static let hoverOpacity = 0.6
}
