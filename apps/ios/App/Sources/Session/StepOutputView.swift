import DesignSystem
import MinoCore
import SwiftUI

struct StepOutputView: View {
    let step: Step
    let source: () async throws(CoreError) -> String

    var body: some View {
        NavigationStack {
            StepOutputContent(command: step.target, pace: pace, since: nil, source: source)
                .navigationTitle(Text(StepText.verb(step)))
                .navigationBarTitleDisplayMode(.inline)
        }
        .presentationDetents([.medium, .large])
    }

    private var pace: OutputPace {
        guard step.isBackground else { return .once }
        return step.status == .running ? .live : .settling
    }
}

enum OutputPace {
    case once
    case live
    case settling
}

struct StepOutputContent: View {
    let command: String
    let pace: OutputPace
    let since: Date?
    let source: () async throws(CoreError) -> String
    @State private var output: String?
    @State private var failure: CoreError?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.large) {
                HStack(alignment: .firstTextBaseline, spacing: Space.medium) {
                    Text(verbatim: command)
                        .font(.mino.code)
                        .textSelection(.enabled)
                    Spacer(minLength: 0)
                    if let since {
                        ElapsedText(since: since)
                            .font(.mino.footnote)
                            .foregroundStyle(.mino.mutedForeground)
                            .fixedSize()
                    }
                }
                Hairline()
                if let output {
                    StepOutputText(output: withoutCommand(output))
                } else if let failure {
                    Text(verbatim: failure.message)
                        .foregroundStyle(.mino.destructive)
                } else {
                    ProgressView()
                        .frame(maxWidth: .infinity)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(Space.large)
        }
        .defaultScrollAnchor(pace == .once ? .top : .bottom)
        .defaultScrollAnchor(.top, for: .alignment)
        .task(id: pace) {
            await refresh()
        }
    }

    private func refresh() async {
        guard await load() else { return }
        switch pace {
        case .once:
            return
        case .settling:
            try? await Task.sleep(for: Self.interval)
            _ = await load()
        case .live:
            while !Task.isCancelled {
                try? await Task.sleep(for: Self.interval)
                guard await load() else { return }
            }
        }
    }

    private func load() async -> Bool {
        guard !Task.isCancelled else { return false }
        do throws(CoreError) {
            output = try await source()
            failure = nil
            return true
        } catch {
            failure = error
            return false
        }
    }

    private func withoutCommand(_ output: String) -> String {
        let echoed = "$ \(command)"
        guard output.hasPrefix(echoed) else { return output }
        return String(output.dropFirst(echoed.count).drop(while: \.isNewline))
    }

    private static let interval = Duration.seconds(1)
}

private struct StepOutputText: View {
    let output: String

    var body: some View {
        Group {
            if output.isEmpty {
                Text(.stepNoOutput)
            } else {
                Text(verbatim: output)
            }
        }
        .font(.mino.code)
        .lineSpacing(ReadingLine.code)
        .foregroundStyle(.mino.mutedForeground)
        .textSelection(.enabled)
    }
}

#Preview {
    StepOutputView(step: Sample.step.step) { "Compiling mino v0.1.0\nFinished in 4.2s" }
}
