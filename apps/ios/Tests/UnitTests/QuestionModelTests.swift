import MinoCore
import Testing

@testable import Mino

struct QuestionModelTests {
    @Test func `empty questions guard index accesses safely`() {
        let model = QuestionModel(questions: [])

        model.text = "ignored"
        model.advance()
        model.goBack()

        #expect(model.question == nil)
        #expect(model.text.isEmpty)
        #expect(!model.canContinue)
        #expect(model.answers.isEmpty)
    }

    @Test func `typing clears single-choice selection`() {
        let option = QuestionOption(label: "SQLite", description: "Local file")
        let question = Question(text: "Storage?", options: [option], isMultiple: false)
        let model = QuestionModel(questions: [question])

        model.toggle(option)
        #expect(model.isPicked(option))

        model.text = "Postgres"

        #expect(!model.isPicked(option))
        #expect(model.answers == ["Postgres"])
    }
}
