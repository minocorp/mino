import DesignSystem
import MinoCore
import SwiftUI

struct ComposerSetup {
    let key: String
    let host: ComputerID
    let root: FilesRoot?
    let isMessage: Bool
    let placeholder: LocalizedStringResource
    let catalogs: [AgentCatalog]
    let choice: ModelChoice?
    let choose: (ModelChoice) -> Void
    var hasPicks = false
    var isBusy = false
    var questionOptionCount = 0
    let submit: () -> Void
    var stop: (() -> Void)?
    var digit: ((Int) -> Bool)?
}

struct Composer<Panel: View>: View {
    let setup: ComposerSetup
    @ViewBuilder let panel: () -> Panel
    @Environment(AppModel.self) private var app
    @State private var state = ComposerState()

    var body: some View {
        let draft = app.drafts.draft(setup.key)
        let suggestions = suggestionList(for: draft.text)
        VStack(alignment: .leading, spacing: 0) {
            panel()
            if !draft.files.isEmpty {
                AttachmentRow(files: draft.files, host: setup.host) { file in
                    app.drafts.update(setup.key) { $0.files.removeAll { $0.id == file.id } }
                }
            }
            field(draft.text, suggestions: suggestions)
            ComposerToolbar(
                setup: setup,
                canSend: canSend(draft),
                state: state,
                text: draft.text,
                write: write,
            )
        }
        .background(.mino.card)
        .clipShape(.rect(cornerRadius: Self.cornerRadius))
        .overlay {
            RoundedRectangle(cornerRadius: Self.cornerRadius)
                .strokeBorder(
                    state.isFocused ? Color.mino.foreground.opacity(Self.focusOpacity) : .mino.input
                )
        }
        .overlay(alignment: .top) {
            if !suggestions.list.isEmpty {
                SuggestionList(suggestions: suggestions.list, active: suggestions.active) {
                    pick($0, in: draft.text)
                }
                .frame(height: 0, alignment: .bottom)
                .offset(y: -Space.small)
            }
        }
        .zIndex(1)
        .task(id: fileQuery(draft.text)) { await searchFiles(fileQuery(draft.text)) }
        .onAppear {
            if setup.isMessage {
                state.focus()
            }
        }
    }

    private func field(_ text: String, suggestions: SuggestionPick) -> some View {
        ComposerField(
            text: text,
            placeholder: String(localized: setup.placeholder),
            selection: state.selection,
            focusToken: state.focusToken,
            change: { text, caret in
                app.drafts.update(setup.key) { $0.text = text }
                state.caret = caret
            },
            move: { state.caret = $0 },
            keys: ComposerKeys(
                focus: { state.isFocused = $0 },
                submit: { submit() },
                suggestion: { take($0, suggestions: suggestions, text: text) },
                digit: setup.digit,
                files: setup.isMessage ? { app.attach($0, to: setup.key, host: setup.host) } : nil,
            ),
        )
    }

    private func canSend(_ draft: ComposerDraft) -> Bool {
        let hasContent = setup.hasPicks || !draft.files.isEmpty || !draft.text.trimmed.isEmpty
        let isUploading = draft.files.contains { $0.state == .uploading }
        return setup.choice != nil && hasContent && !setup.isBusy && !isUploading
    }

    private func submit() {
        if canSend(app.drafts.draft(setup.key)) {
            setup.submit()
        }
    }

    private func write(_ writing: Writing) {
        app.drafts.update(setup.key) { $0.text = writing.text }
        state.place(caret: writing.caret)
        state.focus()
    }

    private static var focusOpacity: Double { 0.25 }
    private static var cornerRadius: CGFloat { 12 }
}

struct SuggestionPick {
    let trigger: Trigger?
    let list: [Suggestion]
    let active: Int
}

extension Composer {
    private func suggestionList(for text: String) -> SuggestionPick {
        let trigger =
            state.dismissed == text ? nil : Triggers.at(Writing(text: text, caret: state.caret))
        let list: [Suggestion]
        switch trigger?.kind {
        case .command:
            let catalog = setup.catalogs.first { $0.agent == setup.choice?.agent }
            list =
                setup.isMessage
                ? Triggers.commands(catalog?.commands ?? [], matching: trigger?.query ?? "") : []
        case .file:
            list = setup.root == nil ? [] : Triggers.files(state.matches)
        case nil:
            list = []
        }
        let active =
            state.cursorQuery == trigger?.query && state.cursor < list.count ? state.cursor : 0
        return SuggestionPick(trigger: trigger, list: list, active: active)
    }

    private func take(_ key: SuggestionKey, suggestions: SuggestionPick, text: String) -> Bool {
        guard let trigger = suggestions.trigger, !suggestions.list.isEmpty else { return false }
        let count = suggestions.list.count
        switch key {
        case .up, .down:
            state.cursorQuery = trigger.query
            state.cursor = (suggestions.active + (key == .up ? -1 : 1) + count) % count
            return true
        case .escape:
            state.dismissed = text
            return true
        case .tab, .enter:
            let typed = (text as NSString)
                .substring(
                    with: NSRange(location: trigger.start, length: trigger.end - trigger.start)
                )
            guard key == .tab || typed != suggestions.list[suggestions.active].value else {
                return false
            }
            pick(suggestions.list[suggestions.active], in: text)
            return true
        }
    }

    private func pick(_ suggestion: Suggestion, in text: String) {
        guard let trigger = Triggers.at(Writing(text: text, caret: state.caret)) else { return }
        write(Triggers.complete(text, trigger: trigger, value: suggestion.value))
    }

    private func fileQuery(_ text: String) -> String? {
        guard setup.root != nil, state.dismissed != text,
            let trigger = Triggers.at(Writing(text: text, caret: state.caret)),
            trigger.kind == .file
        else { return nil }
        return trigger.query
    }

    private func searchFiles(_ query: String?) async {
        guard let query, let root = setup.root else {
            state.matches = []
            return
        }
        try? await Task.sleep(for: .milliseconds(Self.searchDelay))
        guard !Task.isCancelled else { return }
        state.matches = await app.searchFiles(query, in: root, on: setup.host)
    }

    private static var searchDelay: Int { 80 }
}

extension Composer where Panel == EmptyView {
    init(setup: ComposerSetup) {
        self.init(setup: setup) { EmptyView() }
    }
}
