import DesignSystem
import MinoCore
import SwiftUI

struct QuestionCard: View {
    @State private var model: QuestionModel
    @State private var isSending = false
    let onAnswer: ([String]) async -> Void

    init(question: OpenQuestion, onAnswer: @escaping ([String]) async -> Void) {
        _model = State(initialValue: QuestionModel(questions: question.questions))
        self.onAnswer = onAnswer
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Space.medium) {
            if let question = model.question {
                QuestionHeader(
                    question: question,
                    index: model.index,
                    count: model.questions.count,
                )
                ForEach(question.options, id: \.label) { option in
                    QuestionOptionRow(
                        option: option,
                        isMultiple: question.isMultiple,
                        isPicked: model.isPicked(option),
                    ) {
                        model.toggle(option)
                    }
                }
                QuestionAnswerField(model: model, isSending: isSending) {
                    await submit()
                }
            }
        }
        .padding(Space.large)
        .glassEffect(.regular, in: .rect(cornerRadius: Radius.extraLarge * 2))
    }

    private func submit() async {
        guard model.isLast else {
            model.advance()
            return
        }
        isSending = true
        await onAnswer(model.answers)
        isSending = false
    }
}

private struct QuestionHeader: View {
    let question: Question
    let index: Int
    let count: Int

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: Space.small) {
            Text(verbatim: question.text)
                .font(.mino.headline)
            Spacer(minLength: Space.small)
            if count > 1 {
                Text(.questionCounter(index + 1, count))
                    .font(.mino.footnote.monospacedDigit())
                    .foregroundStyle(.mino.mutedForeground)
            }
        }
    }
}

private struct QuestionOptionRow: View {
    let option: QuestionOption
    let isMultiple: Bool
    let isPicked: Bool
    let toggle: () -> Void

    var body: some View {
        Button(action: toggle) {
            HStack(alignment: .firstTextBaseline, spacing: Space.medium) {
                Image(systemName: symbol)
                    .foregroundStyle(isPicked ? .mino.primary : .mino.mutedForeground)
                VStack(alignment: .leading, spacing: Space.extraSmall / 2) {
                    Text(verbatim: option.label)
                        .font(.mino.body)
                    if !option.description.isEmpty {
                        Text(verbatim: option.description)
                            .font(.mino.footnote)
                            .foregroundStyle(.mino.mutedForeground)
                    }
                }
                Spacer(minLength: 0)
            }
            .padding(Space.medium)
            .background(isPicked ? .mino.accent : .clear, in: .rect(cornerRadius: Radius.large))
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier(AccessibilityID.questionOption)
    }

    private var symbol: String {
        switch (isMultiple, isPicked) {
        case (true, true):
            "checkmark.square.fill"
        case (true, false):
            "square"
        case (false, true):
            "largecircle.fill.circle"
        case (false, false):
            "circle"
        }
    }
}

private struct QuestionAnswerField: View {
    @Bindable var model: QuestionModel
    let isSending: Bool
    let submit: () async -> Void

    var body: some View {
        HStack(spacing: Space.small) {
            TextField(text: $model.typed[model.index], axis: .vertical) {
                Text(.questionOwnAnswer)
            }
            .lineLimit(1...Self.maximumLines)
            .accessibilityIdentifier(AccessibilityID.questionText)
            Button {
                Task {
                    await submit()
                }
            } label: {
                Image(systemName: model.isLast ? "arrow.up" : "arrow.right")
                    .frame(width: TouchTarget.minimum, height: TouchTarget.minimum)
            }
            .buttonStyle(.glassProminent)
            .disabled(!model.canContinue || isSending)
            .accessibilityLabel(Text(model.isLast ? .questionSend : .questionNext))
            .accessibilityIdentifier(AccessibilityID.questionSubmit)
        }
    }

    private static let maximumLines = 4
}

#Preview {
    QuestionCard(question: Sample.question) { _ in }
        .padding(Space.large)
}
