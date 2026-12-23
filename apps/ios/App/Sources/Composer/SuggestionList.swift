import DesignSystem
import MinoCore
import OSLog
import SwiftUI

struct SuggestionList: View {
    let composer: ComposerModel
    let target: ComposerTarget
    @State private var suggestions: [Suggestion] = []
    @State private var commands: [SlashCommand] = []
    @Environment(HomeModel.self) private var home

    var body: some View {
        VStack(spacing: 0) {
            if let trigger, !suggestions.isEmpty {
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(suggestions) { suggestion in
                            SuggestionRow(suggestion: suggestion) {
                                composer.text = trigger.completing(
                                    composer.text,
                                    with: suggestion.value,
                                )
                            }
                        }
                    }
                }
                .scrollBounceBehavior(.basedOnSize)
                .frame(maxHeight: Self.height)
                .fixedSize(horizontal: false, vertical: true)
                Hairline()
            }
        }
        .task(id: trigger) {
            await load()
        }
        .task(id: composer.choice?.agent) {
            await loadCommands()
        }
    }

    private var trigger: SuggestionTrigger? {
        SuggestionTrigger(text: composer.text)
    }

    private func load() async {
        switch trigger {
        case .command(let query):
            suggestions = Suggestion.commands(commands, matching: query)
        case .file(let query):
            await loadFiles(query)
        case nil:
            suggestions = []
        }
    }

    private func loadFiles(_ query: String) async {
        guard let store = home.store, let files = target.files else { return }
        do {
            try await Task.sleep(for: Self.typingPause)
            let matches = try await store.searchFiles(query, in: files, on: target.computer)
            suggestions = Suggestion.files(matches)
        } catch is CancellationError {
            return
        } catch {
            Logger.app.error(
                "file search failed: \(String(describing: error), privacy: .private)"
            )
            suggestions = []
        }
    }

    private func loadCommands() async {
        guard let agent = composer.choice?.agent else { return }
        let known = home.computer(target.computer)?.agents ?? []
        commands = known.first { $0.agent == agent }?.commands ?? []
        guard let store = home.store else { return }
        do throws(CoreError) {
            let catalogs = try await store.agents(for: target.project, on: target.computer)
            commands = catalogs.first { $0.agent == agent }?.commands ?? commands
            await load()
        } catch {
            Logger.app.error("commands failed: \(String(describing: error), privacy: .private)")
        }
    }

    private static let height: CGFloat = 198
    private static let typingPause = Duration.milliseconds(120)
}

private struct SuggestionRow: View {
    let suggestion: Suggestion
    let choose: () -> Void

    var body: some View {
        Button(action: choose) {
            VStack(alignment: .leading, spacing: ReadingLine.compact) {
                Text(verbatim: suggestion.title)
                    .font(.mino.bodyMedium)
                if !suggestion.detail.isEmpty {
                    Text(verbatim: suggestion.detail)
                        .font(.mino.footnote)
                        .foregroundStyle(.mino.mutedForeground)
                }
            }
            .lineLimit(1)
            .padding(.horizontal, Space.large)
            .frame(maxWidth: .infinity, minHeight: Self.height, alignment: .leading)
            .contentShape(.rect)
        }
        .accessibilityIdentifier(AccessibilityID.composerSuggestion)
    }

    private static let height: CGFloat = 54
}

#Preview {
    SuggestionList(
        composer: ComposerModel(draftKey: "preview"),
        target: ComposerTarget(computer: Sample.ref.computer, project: nil, files: nil),
    )
    .environment(HomeModel())
}
