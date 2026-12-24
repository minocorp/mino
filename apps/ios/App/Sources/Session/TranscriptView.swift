import DesignSystem
import MinoCore
import SwiftUI
import TranscriptUI

struct TranscriptView: View {
    let model: SessionModel
    let startsAtTop: Bool
    let undo: ((UInt64, UndoScope) -> Void)?
    let archive: (() -> Void)?
    @State private var position = ScrollPosition()
    @State private var isFollowing = true
    @State private var isPlaced = false

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: Space.extraLarge) {
                Group {
                    if model.hasEarlier {
                        EarlierButton(model: model)
                    }
                    ForEach(model.turns) { turn in
                        TurnView(turn: turn, model: model, undo: undo)
                    }
                    if let archive {
                        ArchiveOffer(archive: archive)
                    }
                    ForEach(model.unsent) { message in
                        UnsentBubble(message: message, model: model)
                    }
                }
                .padding(.horizontal, Self.margin)
            }
            .scrollTargetLayout()
            .padding(.vertical, Space.medium)
        }
        .environment(model)
        .environment(\.proseMargin, Self.margin)
        .scrollPosition($position)
        .defaultScrollAnchor(.bottom)
        .defaultScrollAnchor(.top, for: .alignment)
        .defaultScrollAnchor(isFollowing ? .bottom : .top, for: .sizeChanges)
        .onScrollPhaseChange { previous, phase, context in
            guard phase == .idle else { return }
            settle(after: previous, isAtBottom: context.geometry.isAtBottom)
        }
        .scrollDismissesKeyboard(.interactively)
        .onChange(of: model.unsent.count) { old, new in
            guard new > old else { return }
            follow()
        }
        .onChange(of: model.isLoaded, initial: true) { _, isLoaded in
            guard isLoaded, !isPlaced else { return }
            isPlaced = true
            place()
        }
        .overlay {
            if !model.isLoaded {
                ProgressView()
            }
        }
    }

    private func place() {
        guard startsAtTop, let last = model.turns.last else { return }
        isFollowing = false
        position.scrollTo(id: last.id, anchor: .top)
    }

    private func follow() {
        isFollowing = true
        withAnimation(.snappy) {
            position.scrollTo(edge: .bottom)
        }
    }

    private func settle(after phase: ScrollPhase, isAtBottom: Bool) {
        guard phase == .animating else {
            isFollowing = isAtBottom
            return
        }
        if isFollowing, !isAtBottom {
            position.scrollTo(edge: .bottom)
        }
    }

    static let margin = Space.large + Space.extraSmall
}

extension ScrollGeometry {
    var isAtBottom: Bool {
        visibleRect.maxY >= contentSize.height + contentInsets.bottom - Space.section
    }
}

private struct ArchiveOffer: View {
    let archive: () -> Void

    var body: some View {
        Button(.sessionArchive, systemImage: "archivebox", action: archive)
            .buttonStyle(.minoSecondary)
            .accessibilityIdentifier(AccessibilityID.transcriptArchive)
    }
}

private struct EarlierButton: View {
    let model: SessionModel

    var body: some View {
        Button {
            Task {
                await model.loadEarlier()
            }
        } label: {
            if model.isLoadingEarlier {
                Spinner()
            } else {
                Text(.transcriptEarlier)
            }
        }
        .buttonStyle(.minoSecondary)
        .frame(maxWidth: .infinity)
        .accessibilityIdentifier(AccessibilityID.transcriptEarlier)
    }
}

#Preview {
    TranscriptView(
        model: SessionModel(ref: Sample.ref),
        startsAtTop: false,
        undo: nil,
        archive: nil,
    )
}
