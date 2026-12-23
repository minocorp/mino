import DesignSystem
import MinoCore
import SwiftUI

struct WorkFold: View {
    let label: WorkLabel
    let blocks: [WorkBlock]
    let texts: [UInt64: [MarkdownBlock]]

    var body: some View {
        Fold(title: StepText.label(label)) {
            VStack(alignment: .leading, spacing: Space.medium) {
                ForEach(blocks) { block in
                    switch block {
                    case .text(let id, let text):
                        ReplyText(blocks: texts[id] ?? [], text: text)
                    case .steps(_, let groups):
                        StepsFold(groups: groups)
                    case .agents(_, let steps):
                        AgentLines(steps: steps)
                    }
                }
            }
            .padding(.top, Space.small)
        }
        .accessibilityIdentifier(AccessibilityID.transcriptWork)
    }
}

struct StepsFold: View {
    let groups: [StepGroup]

    var body: some View {
        if steps.count == 1, let step = steps.first {
            StepLine(step: step)
        } else {
            Fold(title: StepText.describe(steps.map(\.step))) {
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(steps) { step in
                        StepLine(step: step)
                    }
                }
                .padding(.leading, Space.medium)
                .overlay(alignment: .leading) {
                    Rectangle()
                        .fill(.mino.border)
                        .frame(width: 1)
                }
            }
        }
    }

    private var steps: [StepRow] {
        groups.flatMap { group in
            switch group {
            case .single(let step):
                [step]
            case .looked(_, let steps):
                steps
            }
        }
    }
}

private struct Fold<Content: View>: View {
    let title: String
    @ViewBuilder let content: () -> Content
    @State private var isOpen = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button {
                withAnimation(.snappy) {
                    isOpen.toggle()
                }
            } label: {
                HStack(spacing: Space.extraSmall) {
                    Text(verbatim: title)
                        .multilineTextAlignment(.leading)
                    Image(systemName: "chevron.right")
                        .font(.system(.caption2, weight: .semibold))
                        .rotationEffect(.degrees(isOpen ? Self.openAngle : 0))
                        .accessibilityHidden(true)
                }
                .font(.mino.callout)
                .foregroundStyle(.mino.mutedForeground)
                .frame(minHeight: Self.height)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityValue(Text(isOpen ? .foldOpen : .foldClosed))
            if isOpen {
                content()
            }
        }
    }

    private static var openAngle: Double { 90 }
    private static var height: CGFloat { Space.section }
}

#Preview {
    StepsFold(groups: [.single(step: Sample.step)])
}
