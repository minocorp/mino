import DesignSystem
import MinoCore
import SwiftUI

struct StepOutputView: View {
    let step: Step
    let source: () async throws(CoreError) -> String
    @State private var output: String?
    @State private var failure: CoreError?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Space.large) {
                    Text(verbatim: step.target)
                        .font(.mino.code)
                        .textSelection(.enabled)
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
            .navigationTitle(Text(StepText.verb(step.action)))
            .navigationBarTitleDisplayMode(.inline)
        }
        .presentationDetents([.medium, .large])
        .task {
            do throws(CoreError) {
                output = try await source()
            } catch {
                failure = error
            }
        }
    }

    private func withoutCommand(_ output: String) -> String {
        let echoed = "$ \(step.target)"
        guard output.hasPrefix(echoed) else { return output }
        return String(output.dropFirst(echoed.count).drop(while: \.isNewline))
    }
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
