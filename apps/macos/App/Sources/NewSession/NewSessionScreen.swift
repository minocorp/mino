import DesignSystem
import MinoCore
import SwiftUI

struct NewSessionScreen: View {
    @Environment(AppModel.self) private var app
    @State private var chosen = ChosenCheckout()

    var body: some View {
        VStack(spacing: 0) {
            ScreenHeader()
            if let place = Places.resolve(app.computers, place: app.place) {
                let checkout = chosen.project == place.project?.id ? chosen.checkout : .current
                VStack(spacing: 0) {
                    if place.host.isOffline {
                        OfflineNote(computer: place.host.computerID)
                    } else {
                        StartComposer(place: place, checkout: checkout)
                            .id("\(place.host.id)/\(place.project?.id ?? "")")
                    }
                    PlaceBar(place: place, checkout: checkout) { next in
                        chosen = ChosenCheckout(project: place.project?.id, checkout: next)
                    }
                }
                .padding(.horizontal, Layout.readingPadding)
                .padding(.bottom, Self.lift)
                .frame(maxWidth: Layout.readingWidth, maxHeight: .infinity)
            } else {
                Spacer()
            }
        }
        .frame(maxWidth: .infinity)
    }

    private static let lift: CGFloat = 48
}

private struct ChosenCheckout {
    var project: String?
    var checkout: Checkout = .current
}

private struct StartComposer: View {
    let place: ChosenPlace
    let checkout: Checkout
    @Environment(AppModel.self) private var app
    @State private var catalogs: [AgentCatalog] = []
    @State private var isStarting = false

    var body: some View {
        let choice = ModelChoices.starting(catalogs, last: app.choice)
        Composer(
            setup: ComposerSetup(
                key: DraftBook.newSession,
                host: place.host.computerID,
                root: place.project.map { .project(id: $0.id) },
                isMessage: true,
                placeholder: .composerNew,
                catalogs: catalogs,
                choice: choice,
                choose: { app.choice = $0 },
                isBusy: isStarting,
                submit: { start(choice) },
                stop: nil,
            )
        )
        .task {
            catalogs = await app.catalogs(on: place.host.computerID, project: place.project?.id)
        }
    }

    private func start(_ choice: ModelChoice?) {
        guard let choice, let store = app.store else { return }
        isStarting = true
        let taken = app.drafts.take(DraftBook.newSession)
        let host = place.host.computerID
        Task {
            do throws(CoreError) {
                let attachments = try await app.uploaded(taken.files, to: host)
                let request = StartRequest(
                    project: place.project?.id,
                    checkout: checkout,
                    choice: choice,
                    draft: Draft(text: taken.text.trimmed, attachments: attachments),
                )
                let ref = try await store.startSession(request, on: host)
                app.open(ref)
            } catch {
                isStarting = false
                app.drafts.giveBack(DraftBook.newSession, text: taken.text, files: taken.files)
                app.toasts.fail(error)
            }
        }
    }
}
