import DesignSystem
import MinoCore
import SwiftUI

struct StepOutputView: View {
    let step: StepRow
    let source: () async throws(CoreError) -> String
    @State private var output: String?
    @State private var failure: CoreError?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.medium) {
                Text(verbatim: step.step.target)
                    .font(.mino.code)
                    .textSelection(.enabled)
                if let output {
                    Text(verbatim: output.isEmpty ? String(localized: .stepNoOutput) : output)
                        .font(.mino.code)
                        .foregroundStyle(.mino.mutedForeground)
                        .textSelection(.enabled)
                } else if let failure {
                    Text(verbatim: failure.message)
                        .foregroundStyle(.mino.destructive)
                } else {
                    ProgressView()
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(Space.large)
        }
        .navigationTitle(Text(StepText.verb(step.step.action)))
        .navigationBarTitleDisplayMode(.inline)
        .task {
            do throws(CoreError) {
                output = try await source()
            } catch {
                failure = error
            }
        }
    }
}

#Preview {
    NavigationStack {
        StepOutputView(step: Sample.step) { "Compiling mino v0.1.0\nFinished in 4.2s" }
    }
}
