import DesignSystem
import MinoCore
import SwiftUI

struct TerminalsView: View {
    @State private var model: TerminalsModel
    @State private var keys = TerminalKeys()
    @Environment(HomeModel.self) private var home

    init(ref: SessionRef) {
        _model = State(initialValue: TerminalsModel(ref: ref))
    }

    var body: some View {
        Group {
            if let terminal = model.current, let store = home.store {
                TerminalScreen(
                    terminal: terminal,
                    computer: model.ref.computer,
                    home: store,
                    keys: keys,
                ) {
                    model.forget(terminal)
                }
                .id(terminal.id)
                .padding(.horizontal, Space.small)
            } else {
                TerminalPlaceholder(model: model)
            }
        }
        .background(.mino.background)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if model.current != nil {
                KeyRow(keys: keys)
            }
        }
        .navigationTitle(title)
        .navigationSubtitle(Text(verbatim: home.item(model.ref)?.sessionSubtitle ?? ""))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                TerminalMenu(model: model)
            }
        }
        .failureAlert($model.failure)
        .task {
            await model.load(home.store)
        }
    }

    private var title: Text {
        guard let current = model.current else { return Text(.terminalTitle) }
        return Text(.terminalNumbered(Int(current.number)))
    }
}

private struct TerminalPlaceholder: View {
    let model: TerminalsModel
    @Environment(HomeModel.self) private var home

    var body: some View {
        switch model.phase {
        case .loading:
            ProgressView()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        case .ready:
            ContentUnavailableView {
                Label(.terminalEmptyTitle, systemImage: "terminal")
            } description: {
                Text(.terminalEmptyMessage)
            } actions: {
                Button(.terminalNew) {
                    Task {
                        await model.open(home.store)
                    }
                }
                .buttonStyle(.minoPrimary)
                .accessibilityIdentifier(AccessibilityID.terminalNew)
            }
        case .failed:
            ContentUnavailableView {
                Label(.terminalFailedTitle, systemImage: "exclamationmark.triangle")
            } actions: {
                Button(.terminalRetry) {
                    Task {
                        await model.load(home.store)
                    }
                }
                .buttonStyle(.minoPrimary)
                .accessibilityIdentifier(AccessibilityID.terminalRetry)
            }
        }
    }
}

private struct TerminalMenu: View {
    let model: TerminalsModel
    @Environment(HomeModel.self) private var home
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Menu {
            ForEach(model.terminals, id: \.id) { terminal in
                Toggle(isOn: isCurrent(terminal)) {
                    Text(.terminalNumbered(Int(terminal.number)))
                }
            }
            Divider()
            Button(.terminalNew, systemImage: "plus") {
                Task {
                    await model.open(home.store)
                }
            }
            if let current = model.current {
                Button(.terminalClose, systemImage: "xmark", role: .destructive) {
                    Task {
                        if await model.close(current, store: home.store) {
                            dismiss()
                        }
                    }
                }
            }
        } label: {
            Label(.terminalMenu, systemImage: "rectangle.stack")
        }
        .accessibilityIdentifier(AccessibilityID.terminalMenu)
    }

    private func isCurrent(_ terminal: Terminal) -> Binding<Bool> {
        Binding {
            model.current?.id == terminal.id
        } set: { isOn in
            guard isOn else { return }
            model.select(terminal)
        }
    }
}

private struct KeyRow: View {
    let keys: TerminalKeys

    var body: some View {
        GlassEffectContainer(spacing: 0) {
            HStack(spacing: Space.extraSmall) {
                ForEach(TerminalKey.allCases) { key in
                    Button {
                        press(key)
                    } label: {
                        KeyCapLabel(cap: key.cap)
                            .foregroundStyle(isOn(key) ? .mino.primaryForeground : .mino.foreground)
                            .frame(maxWidth: .infinity, minHeight: TouchTarget.minimum)
                            .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .glassEffect(glass(for: key), in: .rect(cornerRadius: Radius.large))
                    .accessibilityLabel(Text(key.name))
                    .accessibilityAddTraits(isOn(key) ? .isSelected : [])
                    .accessibilityIdentifier(AccessibilityID.terminalKey)
                }
            }
        }
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .padding(Space.small)
    }

    private func isOn(_ key: TerminalKey) -> Bool {
        key == .control && keys.isControlOn
    }

    private func glass(for key: TerminalKey) -> Glass {
        isOn(key) ? .regular.tint(.mino.primary).interactive() : .regular.interactive()
    }

    private func press(_ key: TerminalKey) {
        if key == .control {
            keys.isControlOn.toggle()
        }
        keys.press?(key)
    }
}

private struct KeyCapLabel: View {
    let cap: KeyCap

    var body: some View {
        switch cap {
        case .text(let text):
            Text(verbatim: text)
                .font(.mino.footnoteMedium)
        case .symbol(let name):
            Image(systemName: name)
                .font(.system(.footnote, weight: .medium))
        }
    }
}

#Preview {
    NavigationStack {
        TerminalsView(ref: Sample.ref)
    }
    .environment(HomeModel())
}
