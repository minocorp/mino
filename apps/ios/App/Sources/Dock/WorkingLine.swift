import DesignSystem
import MinoCore
import SwiftUI

struct WorkingLine: View {
    let step: Step?
    let delay: Delay?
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
        if let delay {
            return StepText.progress(delay)
        }
        return typeSize.isAccessibilitySize ? StepText.activity(step) : StepText.progress(step)
    }
}

#Preview {
    WorkingLine(step: Sample.step.step, delay: nil, since: .now, isWriting: false) {}
}
