import DesignSystem
import MinoCore
import SwiftUI

struct ReplyDock: View {
    let model: SessionModel
    let item: InboxItem
    @Bindable var composer: ComposerModel
    @State private var delivery = SendDelivery.steer
    @Environment(HomeModel.self) private var home

    var body: some View {
        DockSurface {
            ForEach(item.session.queued, id: \.id) { message in
                QueuedLine(message: message, isHeld: !isWorking) { action in
                    Task {
                        await act(action, on: message)
                    }
                }
                Hairline()
            }
            if isWorking {
                WorkingLine(
                    step: model.runningStep ?? item.runningStep,
                    since: item.workingSince,
                    isWriting: !composer.isEmpty,
                ) {
                    Task {
                        await stop()
                    }
                }
                Hairline()
            }
            ComposerView(
                composer: composer,
                prompt: .composerReply,
                target: target,
                send: send,
            ) {
                if isWorking {
                    DeliveryMenu(delivery: $delivery)
                } else {
                    ModelMenu(choice: $composer.choice, catalogs: agents)
                }
            }
        }
        .onChange(of: item.session.choice, initial: true) { _, choice in
            composer.adopt(choice, catalogs: agents)
        }
    }

    private var isWorking: Bool {
        item.session.status == .working
    }

    private var agents: [AgentCatalog] {
        let all = home.computer(model.ref.computer)?.agents ?? []
        return all.filter { $0.agent == item.session.choice.agent }
    }

    private var target: ComposerTarget {
        ComposerTarget(
            computer: model.ref.computer,
            project: item.session.project,
            files: .session(id: model.ref.session.rawValue),
        )
    }

    private func send() {
        guard let choice = composer.choice else { return }
        let draft = composer.take()
        let chosen = isWorking ? delivery : .steer
        delivery = .steer
        Task {
            await model.send(draft, choice: choice, delivery: chosen)
        }
    }

    private func stop() async {
        guard let draft = await model.stop() else { return }
        composer.restore(draft)
    }

    private func act(_ action: QueuedAction, on message: QueuedMessage) async {
        guard await model.cancelQueued(message) else { return }
        switch action {
        case .send:
            let choice = ModelChoice(
                agent: item.session.choice.agent,
                model: message.model,
                effort: message.effort,
            )
            await model.send(message.draft, choice: choice, delivery: .steer)
        case .edit:
            composer.restore(message.draft)
        case .cancel:
            break
        }
    }
}

private struct DeliveryMenu: View {
    @Binding var delivery: SendDelivery

    var body: some View {
        Menu {
            ForEach([SendDelivery.steer, .queue], id: \.self) { option in
                Toggle(isOn: isChosen(option)) {
                    Text(option.title)
                    Text(option.detail)
                    Image(systemName: option.symbol)
                }
            }
        } label: {
            ToolChip(title: Text(delivery.title)) {
                Image(systemName: delivery.symbol)
            }
        }
        .accessibilityIdentifier(AccessibilityID.replyDelivery)
    }

    private func isChosen(_ option: SendDelivery) -> Binding<Bool> {
        Binding {
            delivery == option
        } set: { _ in
            delivery = option
        }
    }
}

extension SendDelivery {
    var title: LocalizedStringResource {
        switch self {
        case .steer:
            .deliveryNow
        case .queue:
            .deliveryLater
        }
    }

    var detail: LocalizedStringResource {
        switch self {
        case .steer:
            .deliveryNowDetail
        case .queue:
            .deliveryLaterDetail
        }
    }

    var symbol: String {
        switch self {
        case .steer:
            "arrow.turn.down.right"
        case .queue:
            "clock"
        }
    }
}

#Preview {
    ReplyDock(
        model: SessionModel(ref: Sample.ref),
        item: Sample.item,
        composer: ComposerModel(draftKey: "preview"),
    )
    .environment(HomeModel(computers: [Sample.computer]))
}
