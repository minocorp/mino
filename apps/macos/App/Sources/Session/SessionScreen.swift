import DesignSystem
import MinoCore
import SwiftUI

struct SessionScreen: View {
    let ref: SessionRef
    let insetWidth: CGFloat
    @Environment(AppModel.self) private var app

    var body: some View {
        if app.isLoaded, let model = app.session(ref) {
            SessionContent(model: model, insetWidth: insetWidth)
        } else {
            Color.clear
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }
}

private struct SessionContent: View {
    let model: SessionModel
    let insetWidth: CGFloat
    @Environment(AppModel.self) private var app
    @Environment(\.appearsActive) private var appearsActive

    var body: some View {
        let isPanelOpen = model.panel.isOpen
        let isMaximized = isPanelOpen && app.isPanelMaximized
        HStack(spacing: 0) {
            if !isMaximized {
                VStack(spacing: 0) {
                    ConversationView(model: model)
                    SessionComposerArea(model: model)
                        .padding(.horizontal, Layout.readingPadding)
                        .padding(.bottom, Space.large)
                        .frame(maxWidth: Layout.readingWidth)
                }
                .frame(maxWidth: .infinity)
            }
            if isPanelOpen {
                SidePanel(model: model, available: insetWidth, isMaximized: isMaximized)
                    .transition(.opacity)
            }
        }
        .animation(.snappy(duration: Self.panelAnimation), value: isPanelOpen)
        .animation(.snappy(duration: Self.panelAnimation), value: isMaximized)
        .task(id: model.item?.session.isUnread) {
            if appearsActive {
                model.markRead()
            }
        }
        .onChange(of: appearsActive) {
            if appearsActive {
                model.markRead()
            }
        }
    }

    private static let panelAnimation = 0.2
}

private struct SessionComposerArea: View {
    let model: SessionModel

    var body: some View {
        if let item = model.item {
            if item.isOffline {
                OfflineNote(
                    computer: item.id.computer,
                    detail: model.turns.isEmpty ? .offlineLater : .offlineReadNow,
                )
            } else if let question = model.question {
                QuestionComposer(model: model, question: question)
                    .id(question.entry)
            } else {
                ReplyComposer(model: model)
            }
        }
    }
}

struct OfflineNote: View {
    let computer: ComputerID
    var detail: LocalizedStringResource?
    @Environment(AppModel.self) private var app

    var body: some View {
        let target = app.computer(computer)
        Group {
            if target?.isLocal ?? true {
                HStack(spacing: Space.medium) {
                    Text(.offlineLocal)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Button {
                        Task { await app.startLocal() }
                    } label: {
                        HStack(spacing: Space.small) {
                            if app.isStartingLocal {
                                Spinner()
                            }
                            Text(.offlineStart)
                        }
                    }
                    .buttonStyle(.mino(.outline))
                    .disabled(app.isStartingLocal)
                }
                .padding(.leading, Space.large)
                .padding(.trailing, Space.small + 2)
                .padding(.vertical, Space.small + 2)
            } else {
                Text(offlineText(target?.name ?? ""))
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, Space.large)
                    .padding(.vertical, Space.medium + 2)
            }
        }
        .foregroundStyle(.mino.mutedForeground)
        .background(.mino.card, in: .rect(cornerRadius: Radius.extraLarge))
        .overlay {
            RoundedRectangle(cornerRadius: Radius.extraLarge)
                .strokeBorder(.mino.input)
        }
    }

    private func offlineText(_ name: String) -> LocalizedStringResource {
        guard let detail else { return .offlineRemote(name) }
        return .offlineRemoteDetail(name, String(localized: detail))
    }
}
