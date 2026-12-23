import DesignSystem
import MinoCore
import SwiftUI
import TranscriptUI

struct QuestionDock: View {
    let room: CGFloat
    let isSending: Bool
    let send: ([String]) -> Void
    @State private var model: QuestionModel
    @State private var isFolded = false
    @State private var contentHeight: CGFloat = 0
    @FocusState private var isTyping: Bool

    init(
        questions: [Question],
        room: CGFloat,
        isSending: Bool,
        send: @escaping ([String]) -> Void,
    ) {
        self.room = room
        self.isSending = isSending
        self.send = send
        _model = State(initialValue: QuestionModel(questions: questions))
    }

    var body: some View {
        DockSurface {
            if let question = model.question {
                ScrollView {
                    VStack(spacing: 0) {
                        QuestionHeader(question: question, model: model, isFolded: $isFolded)
                        if !isFolded {
                            ChoiceList(question: question, model: model)
                        }
                    }
                    .onGeometryChange(for: CGFloat.self) { proxy in
                        proxy.size.height
                    } action: { height in
                        contentHeight = height
                    }
                }
                .scrollBounceBehavior(.basedOnSize)
                .frame(height: min(contentHeight, max(room, TouchTarget.minimum)))
            }
            if !isFolded {
                Hairline()
                AnswerField(model: model, isSending: isSending, advance: advance)
                    .focused($isTyping)
            }
        }
    }

    private func advance() {
        guard !model.isLast else {
            isTyping = false
            send(model.answers)
            return
        }
        withAnimation(.snappy) {
            model.advance()
        }
    }
}

private struct QuestionHeader: View {
    let question: Question
    let model: QuestionModel
    @Binding var isFolded: Bool

    var body: some View {
        Button {
            withAnimation(.snappy) {
                isFolded.toggle()
            }
        } label: {
            HStack(alignment: .firstTextBaseline, spacing: Space.medium) {
                ProseText(markdown: question.text, style: .bodyMedium)
                    .lineLimit(isFolded ? 1 : nil)
                    .multilineTextAlignment(.leading)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if model.questions.count > 1 {
                    Text(.questionCounter(model.index + 1, model.questions.count))
                        .font(.mino.footnote.monospacedDigit())
                        .foregroundStyle(.mino.mutedForeground)
                }
                Image(systemName: isFolded ? "chevron.up" : "chevron.down")
                    .font(.system(.footnote, weight: .semibold))
                    .foregroundStyle(.mino.subtleForeground)
                    .accessibilityHidden(true)
            }
            .padding(Space.large)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityHint(Text(isFolded ? .questionUnfold : .questionFold))
        .accessibilityIdentifier(AccessibilityID.questionFold)
    }
}

private struct ChoiceList: View {
    let question: Question
    let model: QuestionModel

    var body: some View {
        VStack(spacing: Space.extraSmall) {
            ForEach(question.options, id: \.label) { option in
                ChoiceRow(
                    option: option,
                    isMultiple: question.isMultiple,
                    isPicked: model.isPicked(option),
                ) {
                    model.toggle(option)
                }
            }
        }
        .padding(.horizontal, Space.small)
        .padding(.bottom, Space.small)
        .sensoryFeedback(.selection, trigger: model.picks)
    }
}

private struct ChoiceRow: View {
    let option: QuestionOption
    let isMultiple: Bool
    let isPicked: Bool
    let toggle: () -> Void

    var body: some View {
        Button(action: toggle) {
            HStack(alignment: .firstTextBaseline, spacing: Space.medium) {
                Image(systemName: symbol)
                    .foregroundStyle(isPicked ? .mino.foreground : .mino.subtleForeground)
                    .contentTransition(.symbolEffect(.replace))
                VStack(alignment: .leading, spacing: ReadingLine.compact) {
                    Text(verbatim: option.label)
                        .font(.mino.body)
                    if !option.description.isEmpty {
                        ProseText(markdown: option.description, style: .footnote)
                            .foregroundStyle(.mino.mutedForeground)
                    }
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, Space.small)
            .padding(.vertical, Space.medium)
            .background(
                isPicked ? .mino.stateSelected : .clear,
                in: .rect(cornerRadius: Radius.large),
            )
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isPicked ? .isSelected : [])
        .accessibilityIdentifier(AccessibilityID.questionOption)
    }

    private var symbol: String {
        if isMultiple {
            isPicked ? "checkmark.square.fill" : "square"
        } else {
            isPicked ? "largecircle.fill.circle" : "circle"
        }
    }
}

private struct AnswerField: View {
    @Bindable var model: QuestionModel
    let isSending: Bool
    let advance: () -> Void

    var body: some View {
        HStack(spacing: Space.small) {
            if model.canGoBack {
                Button {
                    withAnimation(.snappy) {
                        model.goBack()
                    }
                } label: {
                    RoundIcon(symbol: "chevron.left")
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(.questionBack))
                .accessibilityIdentifier(AccessibilityID.questionBack)
            }
            TextField(text: $model.text, axis: .vertical) {
                Text(.questionOwnAnswer)
                    .foregroundStyle(.mino.mutedForeground)
            }
            .font(.mino.body)
            .lineLimit(1...Self.maximumLines)
            .accessibilityIdentifier(AccessibilityID.questionText)
            Button(action: advance) {
                Text(model.isLast ? .questionSend : .questionNext)
            }
            .buttonStyle(.minoPrimary)
            .disabled(!model.canContinue || isSending)
            .accessibilityIdentifier(AccessibilityID.questionSubmit)
        }
        .padding(.leading, model.canGoBack ? Space.extraSmall : Space.large)
        .padding(.trailing, Space.small)
        .padding(.vertical, Space.small)
    }

    private static let maximumLines = 4
}

#Preview {
    QuestionDock(questions: Sample.questions, room: 400, isSending: false) { _ in }
}
