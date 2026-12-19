import DesignSystem
import MinoCore
import PhotosUI
import SwiftUI

struct ComposerActions {
    let send: () async -> Void
    let stop: () async -> Void
    let attach: ([PhotosPickerItem]) async -> Void
}

struct ComposerView: View {
    @Bindable var composer: ComposerModel
    let catalogs: [AgentCatalog]
    let isWorking: Bool
    let actions: ComposerActions

    var body: some View {
        VStack(alignment: .leading, spacing: Space.small) {
            if !composer.attachments.isEmpty || composer.uploading > 0 {
                AttachmentStrip(composer: composer)
            }
            TextField(text: $composer.text, axis: .vertical) {
                Text(.composerPlaceholder)
            }
            .font(.mino.body)
            .lineLimit(1...Self.maximumLines)
            .accessibilityIdentifier(AccessibilityID.composerText)
            HStack(spacing: Space.small) {
                AttachButton(attach: actions.attach)
                ModelMenu(choice: $composer.choice, catalogs: catalogs)
                Spacer()
                ComposerButton(
                    isStop: isWorking && composer.text.trimmed.isEmpty,
                    canSend: composer.canSend,
                    actions: actions,
                )
            }
        }
        .padding(Space.medium)
        .glassEffect(.regular, in: .rect(cornerRadius: Self.cornerRadius))
    }

    private static let maximumLines = 6
    private static let cornerRadius = Radius.extraLarge * 2
}

private struct AttachButton: View {
    let attach: ([PhotosPickerItem]) async -> Void
    @State private var items: [PhotosPickerItem] = []

    var body: some View {
        PhotosPicker(selection: $items, maxSelectionCount: Self.limit, matching: .images) {
            Image(systemName: "plus")
                .frame(width: TouchTarget.minimum, height: TouchTarget.minimum)
        }
        .accessibilityLabel(Text(.composerAttach))
        .accessibilityIdentifier(AccessibilityID.composerAttach)
        .task(id: items) {
            guard !items.isEmpty else { return }
            await attach(items)
            items = []
        }
    }

    private static let limit = 4
}

private struct ComposerButton: View {
    let isStop: Bool
    let canSend: Bool
    let actions: ComposerActions

    var body: some View {
        if isStop {
            Button {
                Task {
                    await actions.stop()
                }
            } label: {
                Image(systemName: "stop.fill")
                    .frame(width: TouchTarget.minimum, height: TouchTarget.minimum)
            }
            .buttonStyle(.glass)
            .accessibilityLabel(Text(.composerStop))
            .accessibilityIdentifier(AccessibilityID.composerStop)
        } else {
            Button {
                Task {
                    await actions.send()
                }
            } label: {
                Image(systemName: "arrow.up")
                    .frame(width: TouchTarget.minimum, height: TouchTarget.minimum)
            }
            .buttonStyle(.glassProminent)
            .disabled(!canSend)
            .accessibilityLabel(Text(.composerSend))
            .accessibilityIdentifier(AccessibilityID.composerSend)
        }
    }
}

private struct AttachmentStrip: View {
    let composer: ComposerModel

    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: Space.small) {
                ForEach(composer.attachments, id: \.id) { attachment in
                    Button {
                        composer.remove(attachment)
                    } label: {
                        Label(.composerPhoto, systemImage: "xmark.circle.fill")
                            .font(.mino.footnote)
                    }
                    .buttonStyle(.glass)
                }
                if composer.uploading > 0 {
                    ProgressView()
                }
            }
        }
        .scrollIndicators(.hidden)
    }
}

#Preview {
    ComposerView(
        composer: ComposerModel(),
        catalogs: Sample.catalogs,
        isWorking: false,
        actions: ComposerActions(send: {}, stop: {}, attach: { _ in }),
    )
    .padding(Space.large)
}
