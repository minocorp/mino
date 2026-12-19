import DesignSystem
import MinoCore
import SwiftUI

struct SessionScreen: View {
    let ref: SessionRef
    @Environment(AppModel.self) private var app

    var body: some View {
        if app.isLoaded, let model = app.session(ref) {
            SessionContent(model: model)
        } else {
            ScreenHeader()
                .frame(maxHeight: .infinity, alignment: .top)
        }
    }
}

private struct SessionContent: View {
    let model: SessionModel
    @Environment(\.appearsActive) private var appearsActive
    @State private var width: CGFloat = 0

    var body: some View {
        HStack(spacing: 0) {
            VStack(spacing: 0) {
                SessionHeader(model: model)
                ConversationView(model: model)
                SessionComposerArea(model: model)
                    .padding(.horizontal, Layout.readingPadding)
                    .padding(.bottom, Space.large)
                    .frame(maxWidth: Layout.readingWidth)
            }
            .frame(maxWidth: .infinity)
            if model.panel.isOpen {
                SidePanel(model: model, available: width)
                    .transition(.opacity)
            }
        }
        .onGeometryChange(for: CGFloat.self) {
            $0.size.width
        } action: {
            width = $0
        }
        .animation(.snappy(duration: Self.panelAnimation), value: model.panel.isOpen)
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

private struct SessionHeader: View {
    let model: SessionModel
    @Environment(AppModel.self) private var app

    var body: some View {
        ScreenHeader {
            if let item = model.item {
                Text(verbatim: item.session.title)
                    .fontWeight(.medium)
                    .lineLimit(1)
                Text(place(of: item))
                    .foregroundStyle(.mino.mutedForeground)
                    .lineLimit(1)
                Spacer(minLength: Space.large)
                if let branch = model.branch {
                    HStack(spacing: Space.extraSmall + 2) {
                        Image(systemName: "arrow.triangle.branch")
                        Text(verbatim: branch)
                            .lineLimit(1)
                    }
                    .foregroundStyle(.mino.mutedForeground)
                    .fixedSize()
                }
                IconButton(
                    symbol: "sidebar.right",
                    label: model.panel.isOpen ? .menuHidePanel : .menuShowPanel,
                    isActive: model.panel.isOpen,
                ) {
                    model.togglePanel()
                }
            }
        }
    }

    private func place(of item: InboxItem) -> LocalizedStringResource {
        let name = item.project ?? SessionGroups.noProject
        let isLocal = app.computer(item.id.computer)?.isLocal ?? true
        return isLocal ? .headerPlace(name) : .headerPlaceOnHost(name, item.hostName)
    }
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
