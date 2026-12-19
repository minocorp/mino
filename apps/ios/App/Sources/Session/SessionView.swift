import DesignSystem
import MinoCore
import SwiftUI

struct SessionView: View {
    @Environment(HomeModel.self) private var home
    @State private var model: SessionModel
    @State private var composer = ComposerModel()

    init(ref: SessionRef) {
        _model = State(initialValue: SessionModel(ref: ref))
    }

    var body: some View {
        TranscriptList(model: model)
            .safeAreaInset(edge: .bottom, spacing: 0) {
                SessionComposer(model: model, composer: composer, catalogs: catalogs)
            }
            .navigationTitle(Text(verbatim: item?.session.title ?? ""))
            .navigationSubtitle(Text(verbatim: item?.place ?? ""))
            .navigationBarTitleDisplayMode(.inline)
            .navigationDestination(for: ChangesRoute.self) { route in
                if let store = model.store {
                    ChangesView { () async throws(CoreError) in
                        try await store.changes(in: route.turn)
                    }
                }
            }
            .navigationDestination(for: StepRow.self) { step in
                if let store = model.store {
                    StepOutputView(step: step) { () async throws(CoreError) in
                        try await store.output(of: step.id)
                    }
                }
            }
            .alert(isPresented: hasFailure, error: model.failure.map(FailureAlert.init)) {}
            .task {
                await model.follow(home.store)
            }
            .task(id: isUnread) {
                if isUnread {
                    await model.markRead()
                }
            }
            .onChange(of: item?.session.choice, initial: true) { _, choice in
                composer.adopt(choice, catalogs: catalogs)
            }
    }

    private var item: InboxItem? {
        home.item(model.ref)
    }

    private var isUnread: Bool {
        item?.session.isUnread ?? false
    }

    private var catalogs: [AgentCatalog] {
        let agent = item?.session.choice.agent
        let all = home.computer(model.ref.computer)?.agents ?? []
        return all.filter { $0.agent == agent }
    }

    private var hasFailure: Binding<Bool> {
        Binding {
            model.failure != nil
        } set: { isShown in
            if !isShown {
                model.failure = nil
            }
        }
    }
}

struct FailureAlert: LocalizedError {
    let failure: CoreError

    var errorDescription: String? {
        failure.message
    }
}

private struct SessionComposer: View {
    let model: SessionModel
    let composer: ComposerModel
    let catalogs: [AgentCatalog]
    @Environment(HomeModel.self) private var home

    var body: some View {
        Group {
            if let question = model.question {
                QuestionCard(question: question) { answers in
                    await model.answer(answers, to: question.entry)
                }
                .id(question.entry)
            } else {
                ComposerView(
                    composer: composer,
                    catalogs: catalogs,
                    isWorking: model.isWorking,
                    actions: actions,
                )
            }
        }
        .padding(.horizontal, Space.medium)
        .padding(.bottom, Space.small)
    }

    private var actions: ComposerActions {
        ComposerActions(
            send: {
                guard let choice = composer.choice else { return }
                let draft = composer.take()
                if await !model.send(draft, choice: choice) {
                    composer.restore(draft)
                }
            },
            stop: {
                if let draft = await model.stop() {
                    composer.restore(draft)
                }
            },
            attach: { items in
                guard let store = home.store else { return }
                await composer.attach(items, store: store, computer: model.ref.computer)
            },
        )
    }
}

#Preview {
    NavigationStack {
        SessionView(ref: Sample.ref)
    }
    .environment(HomeModel(computers: [Sample.computer], sections: Sample.sections))
}
