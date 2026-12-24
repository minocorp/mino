import DesignSystem
import MinoCore
import SwiftUI

struct StepLine: View {
    let step: StepRow
    @State private var isShown = false
    @Environment(SessionModel.self) private var session

    var body: some View {
        Button {
            isShown = true
        } label: {
            HStack(spacing: Space.small) {
                Text(StepText.verb(step.step))
                    .foregroundStyle(.mino.mutedForeground)
                    .fixedSize()
                Text(verbatim: StepText.shownTarget(step.step))
                    .lineLimit(1)
                    .truncationMode(.middle)
                StepResult(step: step.step)
                Spacer(minLength: 0)
            }
            .font(.mino.callout)
            .frame(minHeight: TouchTarget.minimum)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier(AccessibilityID.transcriptStep)
        .sheet(isPresented: $isShown) {
            StepOutputView(step: step.step) { () async throws(CoreError) in
                guard let store = session.store else { throw .Offline }
                return try await store.output(of: step.id)
            }
        }
    }
}

private struct StepResult: View {
    let step: Step

    var body: some View {
        switch step.status {
        case .failed:
            Text(.stepFailed)
                .foregroundStyle(.mino.destructive)
                .fixedSize()
        case .stopped:
            Text(.stepStopped)
                .foregroundStyle(.mino.mutedForeground)
                .fixedSize()
        case .running where step.isBackground:
            Text(.stepBackground)
                .foregroundStyle(.mino.mutedForeground)
                .fixedSize()
        case .running:
            Spinner()
        case .done:
            LineCounts(added: step.added, removed: step.removed)
        }
    }
}

#Preview {
    StepLine(step: Sample.step)
        .environment(SessionModel(ref: Sample.ref))
}
