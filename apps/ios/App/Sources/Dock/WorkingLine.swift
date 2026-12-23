import DesignSystem
import MinoCore
import SwiftUI

struct WorkingLine: View {
    let step: Step?
    let since: Date
    let isWriting: Bool
    let stop: (() -> Void)?
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        HStack(spacing: Space.small) {
            StatusLabel(tone: .working)
            ShimmerText(Text(progress))
                .lineLimit(1)
                .truncationMode(.middle)
            Spacer(minLength: Space.small)
            ElapsedText(since: since)
                .foregroundStyle(.mino.mutedForeground)
                .fixedSize()
            if let stop {
                Button(action: stop) {
                    RoundIcon(symbol: "stop.fill", isFilled: !isWriting)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(.composerStop))
                .accessibilityIdentifier(AccessibilityID.replyStop)
            }
        }
        .font(.mino.callout)
        .padding(.leading, Space.large)
        .padding(.trailing, Space.extraSmall)
        .padding(.top, Space.extraSmall)
    }

    private var progress: LocalizedStringResource {
        typeSize.isAccessibilitySize ? StepText.activity(step) : StepText.progress(step)
    }
}

#Preview {
    WorkingLine(step: Sample.step.step, since: .now, isWriting: false) {}
}
