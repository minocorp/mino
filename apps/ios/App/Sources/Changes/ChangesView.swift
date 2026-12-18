import DesignSystem
import MinoCore
import SwiftUI
import TranscriptUI

struct ChangesView: View {
    @State private var model: ChangesModel
    @State private var isWrapped = false
    @State private var width: CGFloat = 0

    init(source: @escaping () async throws(CoreError) -> [DiffFile]) {
        _model = State(initialValue: ChangesModel(source: source))
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0, pinnedViews: [.sectionHeaders]) {
                ForEach(model.files) { file in
                    Section {
                        if !model.isFolded(file) {
                            FileDiffView(file: file, isWrapped: isWrapped, width: width)
                        }
                    } header: {
                        FileHeader(file: file, isFolded: model.isFolded(file)) {
                            model.toggle(file)
                        }
                    }
                }
            }
        }
        .onGeometryChange(for: CGFloat.self) {
            $0.size.width
        } action: {
            width = $0
        }
        .overlay {
            ChangesState(model: model)
        }
        .navigationTitle(Text(.changesTitle))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Toggle(isOn: $isWrapped) {
                    Label(.changesWrap, systemImage: "text.alignleft")
                }
                .accessibilityIdentifier(AccessibilityID.changesWrap)
            }
        }
        .task {
            await model.load()
        }
    }
}

private struct ChangesState: View {
    let model: ChangesModel

    var body: some View {
        if !model.isLoaded {
            ProgressView()
        } else if let failure = model.failure {
            ContentUnavailableView {
                Label(.changesFailed, systemImage: "exclamationmark.triangle")
            } description: {
                Text(verbatim: failure.message)
            }
        } else if model.files.isEmpty {
            ContentUnavailableView {
                Label(.changesEmpty, systemImage: "doc.text.magnifyingglass")
            }
        }
    }
}

private struct FileHeader: View {
    let file: DiffFile
    let isFolded: Bool
    let toggle: () -> Void

    var body: some View {
        Button(action: toggle) {
            HStack(spacing: Space.small) {
                Image(systemName: isFolded ? "chevron.right" : "chevron.down")
                    .font(.mino.caption)
                    .foregroundStyle(.mino.mutedForeground)
                    .frame(width: Space.large)
                Text(verbatim: FilePath.name(file.path))
                    .font(.mino.callout.weight(.semibold))
                    .lineLimit(1)
                Text(verbatim: FilePath.folder(file.path))
                    .font(.mino.footnote)
                    .foregroundStyle(.mino.mutedForeground)
                    .lineLimit(1)
                    .truncationMode(.head)
                Spacer(minLength: Space.small)
                LineCounts(added: file.added, removed: file.removed)
            }
            .padding(.horizontal, Space.large)
            .padding(.vertical, Space.medium)
            .background(.bar)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }
}

private struct FileDiffView: View {
    let file: DiffFile
    let isWrapped: Bool
    let width: CGFloat

    var body: some View {
        if file.hunks.isEmpty {
            Text(.changesNoDiff)
                .font(.mino.footnote)
                .foregroundStyle(.mino.mutedForeground)
                .padding(Space.large)
        } else if isWrapped {
            HunkList(hunks: file.hunks, width: width)
        } else {
            ScrollView(.horizontal) {
                HunkList(hunks: file.hunks, width: width)
                    .fixedSize(horizontal: true, vertical: false)
            }
            .scrollIndicators(.hidden)
        }
    }
}

private struct HunkList: View {
    let hunks: [DiffHunk]
    let width: CGFloat

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(hunks) { hunk in
                if hunk.hiddenBefore > 0 || !hunk.context.isEmpty {
                    HunkHeader(hunk: hunk)
                        .frame(minWidth: width, alignment: .leading)
                }
                ForEach(hunk.lines) { line in
                    DiffLineView(line: line)
                        .frame(minWidth: width, alignment: .leading)
                }
            }
        }
    }
}

private struct HunkHeader: View {
    let hunk: DiffHunk

    var body: some View {
        HStack(spacing: Space.small) {
            if hunk.hiddenBefore > 0 {
                Image(systemName: "arrow.up.and.down")
                Text(.changesHidden(Int(hunk.hiddenBefore)))
            }
            Text(verbatim: hunk.context)
                .font(.mino.code)
                .lineLimit(1)
        }
        .font(.mino.footnote)
        .foregroundStyle(.mino.mutedForeground)
        .padding(.horizontal, Space.large)
        .padding(.vertical, Space.small)
        .background(.mino.muted)
    }
}

#Preview {
    NavigationStack {
        ChangesView { [Sample.diffFile] }
    }
}
