import DesignSystem
import MinoCore
import SwiftUI

struct ChangesView: View {
    let model: SessionModel
    let turn: UInt64?
    let path: String?
    let isVisible: Bool
    @Environment(\.appearsActive) private var appearsActive
    @State private var loaded: LoadedChanges?
    @State private var open: Set<String> = []

    var body: some View {
        let files = shown?.files ?? []
        VStack(spacing: 0) {
            ChangesHeader(turn: turn, branch: model.branch, files: files) {
                model.showAllChanges()
            }
            ScrollViewReader { reader in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 0, pinnedViews: .sectionHeaders) {
                        note
                        ForEach(files) { file in
                            DiffFileSection(file: file, isOpen: open.contains(file.path)) {
                                open.formSymmetricDifference([file.path])
                            }
                            .id(file.path)
                        }
                    }
                    .padding(.bottom, Space.large)
                }
                .onChange(of: focus, initial: true) { previous, current in
                    if previous.turn != current.turn {
                        open = []
                    }
                    reveal(reader)
                }
            }
        }
        .task(id: request) { await load() }
    }

    @ViewBuilder private var note: some View {
        if let shown {
            Group {
                if let failure = shown.failure {
                    Text(verbatim: failure)
                } else if shown.files.isEmpty {
                    Text(turn == nil ? .changesNone : .changesNoneInTurn)
                }
            }
            .foregroundStyle(.mino.mutedForeground)
            .padding(.horizontal, Space.large)
            .padding(.vertical, Space.medium)
        }
    }

    private var shown: LoadedChanges? {
        guard let loaded, loaded.turn == turn else { return nil }
        return loaded
    }

    private var isActive: Bool {
        isVisible && appearsActive && !model.isOffline
    }

    private var request: ChangesRequest {
        ChangesRequest(turn: turn, version: model.changesVersion, isActive: isActive)
    }

    private var focus: ChangesFocus {
        ChangesFocus(turn: turn, path: path, isLoaded: shown != nil)
    }

    private func load() async {
        guard isActive else { return }
        let turn = turn
        do throws(CoreError) {
            let files =
                if let turn {
                    try await model.changes(in: turn)
                } else {
                    try await model.uncommitted()
                }
            guard !Task.isCancelled else { return }
            loaded = LoadedChanges(turn: turn, files: files, failure: nil)
        } catch {
            guard !Task.isCancelled else { return }
            loaded = LoadedChanges(turn: turn, files: [], failure: failure(of: error))
        }
    }

    private func failure(of error: CoreError) -> String {
        switch error {
        case .Unsupported:
            String(localized: .changesNeedUpdate(model.hostName))
        case .Offline, .NotOwner, .Outdated, .TimedOut, .UnknownComputer, .InvalidAddress,
            .CannotStart, .Rejected:
            error.message
        }
    }

    private func reveal(_ reader: ScrollViewProxy) {
        guard let shown else { return }
        if let path {
            open.insert(path)
            reader.scrollTo(path, anchor: .top)
        } else if open.isEmpty, let first = shown.files.first {
            open.insert(first.path)
        }
    }
}

private struct LoadedChanges {
    let turn: UInt64?
    let files: [DiffFile]
    let failure: String?
}

private struct ChangesRequest: Hashable {
    let turn: UInt64?
    let version: ChangesVersion
    let isActive: Bool
}

private struct ChangesFocus: Equatable {
    let turn: UInt64?
    let path: String?
    let isLoaded: Bool
}

private struct ChangesHeader: View {
    let turn: UInt64?
    let branch: String?
    let files: [DiffFile]
    let showAll: () -> Void

    var body: some View {
        HStack(spacing: Space.small + 2) {
            if let turn {
                HStack(spacing: 2) {
                    Text(.changesTurn(Int(turn)))
                        .fontWeight(.medium)
                        .foregroundStyle(.mino.foreground)
                    IconButton(
                        symbol: "xmark",
                        label: .changesShowAll,
                        side: Self.closeSide,
                        action: showAll,
                    )
                }
                .padding(.leading, Space.small)
                .padding(.trailing, 2)
                .frame(height: Self.chipHeight)
                .background(.mino.muted, in: .rect(cornerRadius: Radius.medium))
                .fixedSize()
            }
            if let branch {
                HStack(spacing: Space.extraSmall + 2) {
                    Image(systemName: "arrow.triangle.branch")
                    Text(verbatim: branch)
                        .lineLimit(1)
                        .truncationMode(.middle)
                }
            }
            Spacer(minLength: Space.small)
            if !files.isEmpty {
                HStack(spacing: Space.small) {
                    Text(.changesFiles(files.count))
                    LineCounts(
                        added: files.reduce(0) { $0 + $1.added },
                        removed: files.reduce(0) { $0 + $1.removed },
                    )
                }
                .monospacedDigit()
                .fixedSize()
            }
        }
        .font(.mino.caption)
        .foregroundStyle(.mino.mutedForeground)
        .padding(.horizontal, Space.medium)
        .frame(height: Self.height)
        .overlay(alignment: .bottom) {
            Rectangle()
                .fill(.mino.border)
                .frame(height: 1)
        }
    }

    private static let height: CGFloat = 32
    private static let chipHeight: CGFloat = 22
    private static let closeSide: CGFloat = 18
}
