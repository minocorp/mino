import DesignSystem
import MinoCore
import SwiftUI

struct ComposerView<Tools: View>: View {
    @Bindable var composer: ComposerModel
    let prompt: LocalizedStringResource
    let target: ComposerTarget?
    let isSending: Bool
    let send: () -> Void
    let tools: Tools
    @State private var source: AttachSource?
    @FocusState private var isFocused: Bool
    @Environment(HomeModel.self) private var home

    init(
        composer: ComposerModel,
        prompt: LocalizedStringResource,
        target: ComposerTarget?,
        isSending: Bool = false,
        send: @escaping () -> Void,
        @ViewBuilder tools: () -> Tools,
    ) {
        self.composer = composer
        self.prompt = prompt
        self.target = target
        self.isSending = isSending
        self.send = send
        self.tools = tools()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if isFocused, let target {
                SuggestionList(composer: composer, target: target)
            }
            if !composer.attachments.isEmpty {
                AttachmentStrip(composer: composer)
            }
            HStack(spacing: 0) {
                if !isOpen {
                    AttachMenu(source: $source, canCommand: composer.text.isEmpty, begin: begin)
                }
                ComposerField(prompt: prompt, text: $composer.text)
                    .focused($isFocused)
                    .padding(.horizontal, isOpen ? Space.large : 0)
                    .padding(.top, isOpen ? Space.small : 0)
            }
            if isOpen {
                HStack(spacing: 0) {
                    AttachMenu(source: $source, canCommand: composer.text.isEmpty, begin: begin)
                    tools
                    Spacer(minLength: 0)
                    SendButton(isSending: isSending, send: finish)
                        .disabled(!composer.canSend || isSending)
                }
                .transition(.toolRow)
            }
        }
        .buttonStyle(.plain)
        .padding(Space.extraSmall)
        .animation(.snappy(duration: 0.28), value: isOpen)
        .attachments(from: $source) { loaded in
            if let name = loaded.oversized.first {
                composer.failure = .Rejected(
                    message: String(localized: .composerFileTooLarge(name))
                )
            }
            guard let target, !loaded.uploads.isEmpty else { return }
            await composer.attach(loaded.uploads, to: target, store: home.store)
        }
        .failureAlert($composer.failure)
    }

    private var isOpen: Bool {
        isFocused || !composer.isEmpty
    }

    private func begin(_ mark: String) {
        let needsSpace = !(composer.text.isEmpty || composer.text.last?.isWhitespace == true)
        composer.text += (needsSpace ? " " : "") + mark
        isFocused = true
    }

    private func finish() {
        send()
        isFocused = false
    }
}

extension AnyTransition {
    static var toolRow: AnyTransition {
        .asymmetric(
            insertion: .opacity.animation(.easeOut(duration: 0.16).delay(0.14)),
            removal: .opacity.animation(.easeOut(duration: 0.08)),
        )
    }
}

private struct ComposerField: View {
    let prompt: LocalizedStringResource
    @Binding var text: String

    var body: some View {
        TextField(text: $text, axis: .vertical) {
            Text(prompt)
                .foregroundStyle(.mino.mutedForeground)
        }
        .font(.mino.body)
        .lineLimit(1...Self.maximumLines)
        .padding(.vertical, Space.medium)
        .accessibilityIdentifier(AccessibilityID.composerText)
    }

    private static let maximumLines = 8
}

private struct SendButton: View {
    let isSending: Bool
    let send: () -> Void

    var body: some View {
        Button(action: send) {
            if isSending {
                Spinner()
                    .frame(width: TouchTarget.minimum, height: TouchTarget.minimum)
            } else {
                RoundIcon(symbol: "arrow.up", isFilled: true)
            }
        }
        .accessibilityLabel(Text(.composerSend))
        .accessibilityIdentifier(AccessibilityID.composerSend)
        .sensoryFeedback(.impact(weight: .light), trigger: isSending) { _, isSending in
            isSending
        }
    }
}

#Preview {
    DockSurface {
        ComposerView(
            composer: ComposerModel(draftKey: "preview"),
            prompt: .composerReply,
            target: nil,
            send: {},
            tools: {},
        )
    }
    .environment(HomeModel())
}
