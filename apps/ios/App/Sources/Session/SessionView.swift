import DesignSystem
import MinoCore
import SwiftUI

struct SessionView: View {
    @Bindable var model: SessionModel
    @State private var height: CGFloat = 0
    @Environment(HomeModel.self) private var home
    @Environment(ComposersModel.self) private var composers
    @Environment(NavigationModel.self) private var navigation

    var body: some View {
        TranscriptView(
            model: model,
            startsAtTop: startsAtTop,
            undo: { turn, scope in
                Task {
                    await undo(turn, scope: scope)
                }
            },
            archive: suggestedArchive,
        )
        .scrollEdgeEffectStyle(.soft, for: .all)
        .safeAreaBar(edge: .bottom) {
            if let item {
                SessionDock(
                    model: model,
                    item: item,
                    composer: composers.reply(to: model.ref),
                    room: height * Self.dockShare,
                )
            }
        }
        .onGeometryChange(for: CGFloat.self) { proxy in
            proxy.size.height
        } action: { newHeight in
            height = newHeight
        }
        .background(.mino.background)
        .navigationTitle(Text(verbatim: item?.session.title ?? ""))
        .navigationSubtitle(Text(verbatim: item?.sessionSubtitle ?? ""))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if let item {
                SessionToolbar(item: item)
            }
        }
        .failureAlert($model.failure)
    }

    private var item: InboxItem? {
        home.item(model.ref)
    }

    private var startsAtTop: Bool {
        item?.tone == .unread
    }

    private var suggestedArchive: (() -> Void)? {
        guard let item, item.isArchiveSuggested else { return nil }
        return {
            navigation.close(item.id)
            home.setArchived(true, item.id)
        }
    }

    private func undo(_ turn: UInt64, scope: UndoScope) async {
        guard let draft = await model.undo(turn, scope: scope) else { return }
        composers.reply(to: model.ref).restore(draft)
    }

    private static let dockShare = 0.55
}

private struct SessionToolbar: ToolbarContent {
    let item: InboxItem

    var body: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            SessionToolbarMenu(item: item)
        }
    }
}

private struct SessionToolbarMenu: View {
    let item: InboxItem
    @State private var renaming: String?
    @State private var isDeleting = false
    @Environment(HomeModel.self) private var home
    @Environment(\.openURL) private var openURL

    var body: some View {
        Menu {
            NavigationLink(value: Route.review(.uncommitted)) {
                Label(.changesUncommitted, systemImage: "plusminus")
            }
            NavigationLink(value: Route.terminal) {
                Label(.terminalTitle, systemImage: "terminal")
            }
            if let pullRequest = item.session.pullRequest, let url = URL(string: pullRequest.url) {
                Button(
                    .sessionOpenPullRequest(Int(pullRequest.number)),
                    systemImage: "arrow.up.right.square",
                ) {
                    openURL(url)
                }
                .accessibilityIdentifier(AccessibilityID.sessionPullRequest)
            }
            if item.session.project != nil {
                Button(.sessionRefreshPullRequests, systemImage: "arrow.clockwise") {
                    Task {
                        await home.checkPullRequests(on: item.id.computer)
                    }
                }
                .accessibilityIdentifier(AccessibilityID.sessionRefreshPullRequests)
            }
            SessionMenuItems(item: item, renaming: $renaming, isDeleting: $isDeleting)
        } label: {
            Label(.sessionMore, systemImage: "ellipsis")
        }
        .disabled(item.isOffline)
        .modifier(SessionMenuPrompts(item: item, renaming: $renaming, isDeleting: $isDeleting))
        .accessibilityIdentifier(AccessibilityID.sessionMore)
    }
}

#Preview {
    NavigationStack {
        SessionView(model: SessionModel(ref: Sample.ref))
    }
    .environment(HomeModel(computers: [Sample.computer], items: Sample.items))
    .environment(NavigationModel())
    .environment(ComposersModel())
}
