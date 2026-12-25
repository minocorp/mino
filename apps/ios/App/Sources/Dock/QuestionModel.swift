import MinoCore
import Observation

@Observable
final class QuestionModel {
    let questions: [Question]
    private(set) var index = 0
    private(set) var picks: [[String]]
    private var typed: [String]

    init(questions: [Question]) {
        self.questions = questions
        typed = Array(repeating: "", count: questions.count)
        picks = Array(repeating: [], count: questions.count)
    }

    var question: Question? {
        questions.indices.contains(index) ? questions[index] : nil
    }

    var text: String {
        get {
            typed.indices.contains(index) ? typed[index] : ""
        }
        set {
            guard typed.indices.contains(index), questions.indices.contains(index) else { return }
            typed[index] = newValue
            if !newValue.trimmed.isEmpty, !questions[index].isMultiple {
                picks[index] = []
            }
        }
    }

    var canGoBack: Bool {
        index > 0
    }

    var isLast: Bool {
        index >= questions.count - 1
    }

    var canContinue: Bool {
        !answer(at: index).isEmpty
    }

    func isPicked(_ option: QuestionOption) -> Bool {
        picks.indices.contains(index) && picks[index].contains(option.label)
    }

    func toggle(_ option: QuestionOption) {
        guard let question, picks.indices.contains(index), typed.indices.contains(index) else {
            return
        }
        let known = picks[index]
        if !question.isMultiple {
            picks[index] = known == [option.label] ? [] : [option.label]
            typed[index] = ""
        } else if known.contains(option.label) {
            picks[index] = known.filter { $0 != option.label }
        } else {
            picks[index] = question.options.map(\.label)
                .filter { $0 == option.label || known.contains($0) }
        }
    }

    var answers: [String] {
        questions.indices.map(answer(at:))
    }

    func advance() {
        index = min(index + 1, max(questions.count - 1, 0))
    }

    func goBack() {
        index = max(index - 1, 0)
    }

    private func answer(at index: Int) -> String {
        guard questions.indices.contains(index), typed.indices.contains(index),
            picks.indices.contains(index)
        else { return "" }
        let own = typed[index].trimmed
        if !questions[index].isMultiple {
            return own.isEmpty ? (picks[index].first ?? "") : own
        }
        return (picks[index] + [own]).filter { !$0.isEmpty }.joined(separator: ", ")
    }
}
