import DesignSystem
import MinoCore
import SwiftUI

struct QuestionPanel: View {
    let question: Question
    let step: Int
    let count: Int
    let picks: [String]
    let pick: (String) -> Void
    let back: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .top, spacing: Space.small) {
                    Text(verbatim: question.text)
                        .fontWeight(.medium)
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    if count > 1 {
                        HStack(spacing: Space.extraSmall + 2) {
                            if step > 0 {
                                IconButton(
                                    symbol: "chevron.left",
                                    label: .questionPrevious,
                                    side: Self.backSide,
                                    action: back,
                                )
                            }
                            Text(.questionStep(step + 1, count))
                                .monospacedDigit()
                        }
                        .foregroundStyle(.mino.mutedForeground)
                        .frame(height: Space.large + Space.extraSmall)
                    }
                }
                .padding(Space.small)
                .padding(.bottom, -2)
                ForEach(numbered, id: \.1.label) { index, option in
                    OptionRow(
                        option: option,
                        number: index + 1,
                        isMultiple: question.isMultiple,
                        isPicked: picks.contains(option.label),
                    ) {
                        pick(option.label)
                    }
                }
            }
            .padding(Space.small)
        }
        .frame(maxHeight: Self.maxHeight)
        .fixedSize(horizontal: false, vertical: true)
        .overlay(alignment: .bottom) {
            Rectangle()
                .fill(.mino.border)
                .frame(height: 1)
        }
    }

    private var numbered: [(Int, QuestionOption)] {
        Array(question.options.enumerated())
    }

    private static let maxHeight: CGFloat = 360
    private static let backSide: CGFloat = 24
}

private struct OptionRow: View {
    let option: QuestionOption
    let number: Int
    let isMultiple: Bool
    let isPicked: Bool
    let pick: () -> Void

    var body: some View {
        ListButton(action: pick) {
            HStack(alignment: .top, spacing: Space.small + 2) {
                badge
                VStack(alignment: .leading, spacing: 0) {
                    Text(verbatim: option.label)
                        .textLine()
                    if !option.description.isEmpty {
                        Text(verbatim: option.description)
                            .foregroundStyle(.mino.mutedForeground)
                            .textLine()
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(.vertical, Space.small)
        }
        .accessibilityAddTraits(isPicked ? .isSelected : [])
    }

    private var badge: some View {
        ZStack {
            if isMultiple {
                RoundedRectangle(cornerRadius: Radius.small)
                    .strokeBorder(isPicked ? Color.mino.primary : .mino.input)
                    .background(
                        isPicked ? Color.mino.primary : .clear,
                        in: .rect(cornerRadius: Radius.small),
                    )
                if isPicked {
                    Image(systemName: "checkmark")
                        .font(.system(size: Self.check, weight: .bold))
                        .foregroundStyle(.mino.primaryForeground)
                }
            } else {
                RoundedRectangle(cornerRadius: Radius.small)
                    .fill(isPicked ? Color.mino.primary : .mino.muted)
                Text(verbatim: "\(number)")
                    .font(.mino.caption)
                    .foregroundStyle(
                        isPicked ? Color.mino.primaryForeground : .mino.mutedForeground
                    )
            }
        }
        .frame(width: Self.side, height: Self.side)
    }

    private static let side: CGFloat = 20
    private static let check: CGFloat = 10
}
