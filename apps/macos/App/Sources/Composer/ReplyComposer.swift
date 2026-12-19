import MinoCore
import SwiftUI

struct ReplyComposer: View {
    let model: SessionModel
    @Environment(AppModel.self) private var app
    @State private var catalogs: [AgentCatalog] = []

    var body: some View {
        let key = model.ref.draftKey
        let session = model.item?.session
        let choice = app.drafts.draft(key).choice ?? session?.choice
        Composer(
            setup: ComposerSetup(
                key: key,
                host: model.ref.computer,
                root: session?.project == nil ? nil : .session(id: model.ref.session.rawValue),
                isMessage: true,
                placeholder: .composerReply,
                catalogs: catalogs.filter { $0.agent == session?.choice.agent },
                choice: choice,
                choose: { chosen in app.drafts.update(key) { $0.choice = chosen } },
                submit: { send(choice) },
                stop: model.isWorking ? { model.stop() } : nil,
            )
        )
        .task(id: session?.project) {
            catalogs = await app.catalogs(on: model.ref.computer, project: session?.project)
        }
    }

    private func send(_ choice: ModelChoice?) {
        guard let choice else { return }
        let key = model.ref.draftKey
        let taken = app.drafts.take(key)
        Task {
            do throws(CoreError) {
                let attachments = try await app.uploaded(taken.files, to: model.ref.computer)
                let draft = Draft(text: taken.text.trimmed, attachments: attachments)
                if await model.send(draft, choice: choice) {
                    app.drafts.update(key) { $0.choice = nil }
                    model.requestEnd()
                } else {
                    app.drafts.giveBack(key, text: taken.text, files: taken.files)
                }
            } catch {
                app.drafts.giveBack(key, text: taken.text, files: taken.files)
                app.toasts.fail(error)
            }
        }
    }
}

struct QuestionComposer: View {
    let model: SessionModel
    let question: OpenQuestion
    @Environment(AppModel.self) private var app
    @State private var catalogs: [AgentCatalog] = []
    @State private var answers: [String] = []
    @State private var picks: [Int: [String]] = [:]

    var body: some View {
        let step = min(answers.count, question.questions.count - 1)
        let current = question.questions[step]
        let picked = picks[step] ?? []
        let key = "\(model.ref.draftKey)/\(question.entry)/\(step)"
        let session = model.item?.session
        Composer(
            setup: ComposerSetup(
                key: key,
                host: model.ref.computer,
                root: session?.project == nil ? nil : .session(id: model.ref.session.rawValue),
                isMessage: false,
                placeholder: current.options.isEmpty ? .answerYours : .answerAnother,
                catalogs: catalogs.filter { $0.agent == session?.choice.agent },
                choice: session?.choice,
                choose: { _ in },
                hasPicks: current.isMultiple && !picked.isEmpty,
                submit: {
                    give(
                        Answers.answer(current, picks: picked, typed: app.drafts.draft(key).text),
                        step: step,
                    )
                },
                digit: { number in pick(number: number, step: step) },
            )
        ) {
            QuestionPanel(
                question: current,
                step: step,
                count: question.questions.count,
                picks: picked,
                pick: { pick($0, step: step) },
                back: { answers = Array(answers.prefix(step - 1)) },
            )
        }
        .id(key)
        .task(id: session?.project) {
            catalogs = await app.catalogs(on: model.ref.computer, project: session?.project)
        }
    }

    private func pick(number: Int, step: Int) -> Bool {
        let options = question.questions[step].options
        guard options.indices.contains(number - 1) else { return false }
        pick(options[number - 1].label, step: step)
        return true
    }

    private func pick(_ label: String, step: Int) {
        let current = question.questions[step]
        if current.isMultiple {
            picks[step] = Answers.toggle(current, picks: picks[step] ?? [], label: label)
            return
        }
        picks[step] = [label]
        app.drafts.update("\(model.ref.draftKey)/\(question.entry)/\(step)") { $0.text = "" }
        give(label, step: step)
    }

    private func give(_ answer: String, step: Int) {
        let given = Array(answers.prefix(step)) + [answer]
        if given.count < question.questions.count {
            answers = given
            return
        }
        Task {
            await model.answer(given, to: question.entry)
            model.requestEnd()
        }
    }
}

enum Answers {
    static func answer(_ question: Question, picks: [String], typed: String) -> String {
        let own = typed.trimmed
        guard question.isMultiple else {
            return own.isEmpty ? picks.first ?? "" : own
        }
        return (picks + [own]).filter { !$0.isEmpty }.joined(separator: ", ")
    }

    static func toggle(_ question: Question, picks: [String], label: String) -> [String] {
        guard picks.contains(label) else {
            return question.options.map(\.label).filter { $0 == label || picks.contains($0) }
        }
        return picks.filter { $0 != label }
    }
}
