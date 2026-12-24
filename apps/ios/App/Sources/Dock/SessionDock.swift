import DesignSystem
import MinoCore
import SwiftUI

struct SessionDock: View {
    let model: SessionModel
    let item: InboxItem
    let composer: ComposerModel
    let room: CGFloat
    @State private var hasAnswered = false
    @State private var isAnswering = false
    @State private var isShowingTasks = false
    @Environment(HomeModel.self) private var home

    var body: some View {
        VStack(spacing: Space.small) {
            if hasAnswered, let next {
                NextSessionButton(item: next)
            }
            if item.isOffline {
                OfflineDock(computer: home.computer(model.ref.computer))
            } else if let question = model.question, item.session.status == .question {
                QuestionDock(
                    questions: question.questions,
                    room: room,
                    isSending: isAnswering,
                ) { answers in
                    Task {
                        await answer(answers, to: question.entry)
                    }
                }
                .id(question.entry)
                .transition(.blurReplace)
            } else {
                if item.session.status == .failed, composer.isEmpty {
                    ContinueButton {
                        await resume()
                    }
                }
                ReplyDock(model: model, item: item, composer: composer) {
                    isShowingTasks = true
                }
                .transition(.blurReplace)
            }
        }
        .animation(.snappy, value: item.session.status)
        .animation(.snappy, value: hasAnswered)
        .animation(.snappy, value: item.session.background.count)
        .sheet(isPresented: $isShowingTasks) {
            BackgroundTasksView(
                tasks: item.isOffline ? [] : item.session.background,
                store: model.store,
            )
        }
    }

    private var next: InboxItem? {
        HomeBoard.waiting(in: home.items).first { $0.id != model.ref }
    }

    private func answer(_ answers: [String], to entry: UInt64) async {
        isAnswering = true
        hasAnswered = await model.answer(answers, to: entry)
        isAnswering = false
    }

    private func resume() async {
        let draft = Draft(text: String(localized: .sessionContinueRequest), attachments: [])
        let choice = composer.choice ?? item.session.choice
        await model.send(draft, choice: choice, delivery: .steer)
    }
}

private struct NextSessionButton: View {
    let item: InboxItem
    @Environment(NavigationModel.self) private var navigation

    var body: some View {
        Button {
            navigation.open(item.id)
        } label: {
            HStack(spacing: Space.small) {
                if let tone = item.tone {
                    StatusLabel(tone: tone)
                }
                Text(.sessionNext)
                    .foregroundStyle(.mino.mutedForeground)
                Text(verbatim: item.session.title)
                    .lineLimit(1)
                Image(systemName: "arrow.right")
                    .font(.system(.footnote, weight: .semibold))
                    .accessibilityHidden(true)
            }
            .font(.mino.calloutMedium)
            .padding(.horizontal, Space.large)
            .frame(minHeight: TouchTarget.minimum)
            .contentShape(.capsule)
        }
        .buttonStyle(.plain)
        .glassEffect(.regular.interactive(), in: .capsule)
        .padding(.horizontal, Space.extraLarge)
        .transition(.move(edge: .bottom).combined(with: .opacity))
        .accessibilityIdentifier(AccessibilityID.sessionNext)
    }
}

private struct ContinueButton: View {
    let resume: () async -> Void
    @State private var isSending = false

    var body: some View {
        Button {
            Task {
                isSending = true
                await resume()
                isSending = false
            }
        } label: {
            Text(.sessionContinue)
        }
        .buttonStyle(.minoPrimary)
        .disabled(isSending)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, Space.large)
        .accessibilityIdentifier(AccessibilityID.sessionContinue)
    }
}

private struct OfflineDock: View {
    let computer: Computer?

    var body: some View {
        DockSurface {
            HStack(alignment: .firstTextBaseline, spacing: Space.medium) {
                Image(systemName: "wifi.slash")
                    .foregroundStyle(.mino.mutedForeground)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: ReadingLine.compact) {
                    Text(.offlineTitle(computer?.shownName ?? ""))
                        .font(.mino.calloutMedium)
                    Text(.offlineDetail(Age.sentence(since: computer?.seenAt ?? .now)))
                        .font(.mino.footnote)
                        .foregroundStyle(.mino.mutedForeground)
                }
                Spacer(minLength: 0)
            }
            .padding(Space.large)
        }
    }
}

#Preview {
    SessionDock(
        model: SessionModel(ref: Sample.ref),
        item: Sample.item,
        composer: ComposerModel(draftKey: "preview"),
        room: 400,
    )
    .environment(HomeModel(computers: [Sample.computer], items: Sample.items))
    .environment(NavigationModel())
}
