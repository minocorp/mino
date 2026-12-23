import DesignSystem
import MinoCore
import SwiftUI

struct ReviewView: View {
    let session: SessionModel
    @State private var model: ReviewModel
    @State private var isListing = false
    @Environment(HomeModel.self) private var home
    @Environment(ComposersModel.self) private var composers
    @Environment(\.dismiss) private var dismiss

    init(session: SessionModel, scope: ReviewScope) {
        self.session = session
        _model = State(initialValue: ReviewModel(session: session, scope: scope))
    }

    var body: some View {
        ScrollViewReader { reader in
            ReviewFiles(model: model)
                .onGeometryChange(for: CGFloat.self) { proxy in
                    proxy.size.height - proxy.safeAreaInsets.bottom
                } action: { _ in
                    reveal(with: reader)
                }
                .onChange(of: model.target) {
                    reveal(with: reader)
                }
                .sheet(isPresented: $isListing) {
                    FileListView(files: model.files) { file in
                        isListing = false
                        reader.scrollTo(file.path, anchor: .top)
                    }
                }
        }
        .background(.mino.background)
        .overlay {
            ReviewPlaceholder(model: model)
        }
        .scrollEdgeEffectStyle(.soft, for: .all)
        .safeAreaBar(edge: .bottom) {
            if let target = model.target {
                CommentField(line: target.number, known: model.comments[target]?.text ?? "") {
                    model.comment($0, on: target)
                }
                .id(target)
            } else if !model.files.isEmpty {
                ReviewBar(commentCount: model.comments.count, finish: finish)
            }
        }
        .navigationTitle(Text(.changesCount(model.files.count)))
        .navigationSubtitle(Text(subtitle))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button(.changesList, systemImage: "list.bullet") {
                    isListing = true
                }
                .disabled(model.files.isEmpty)
                .accessibilityIdentifier(AccessibilityID.changesList)
            }
        }
        .failureAlert(Bindable(model).failure)
        .task(id: session.isLoaded) {
            guard session.isLoaded, !model.isLoaded else { return }
            await model.load()
        }
    }

    private var subtitle: LocalizedStringResource {
        switch model.scope {
        case .turn:
            .changesInTurn
        case .uncommitted:
            .changesUncommitted
        }
    }

    private func reveal(with reader: ScrollViewProxy) {
        guard let target = model.target else { return }
        withAnimation {
            reader.scrollTo(target, anchor: .center)
        }
    }

    private func finish() {
        let chosen = composers.reply(to: session.ref).choice
        guard let choice = chosen ?? home.item(session.ref)?.session.choice else { return }
        let comments = model.orderedComments.map(\.packetLine).joined(separator: "\n")
        let text = String(
            localized: comments.isEmpty ? .changesCommitRequest : .changesCommentRequest(comments)
        )
        Task {
            await session.send(
                Draft(text: text, attachments: []),
                choice: choice,
                delivery: .steer,
            )
        }
        dismiss()
    }
}

private struct ReviewFiles: View {
    let model: ReviewModel

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0, pinnedViews: .sectionHeaders) {
                ForEach(model.files) { file in
                    DiffSection(file: file, model: model)
                        .id(file.path)
                }
            }
        }
    }
}

private struct ReviewPlaceholder: View {
    let model: ReviewModel

    var body: some View {
        if let failure = model.loadFailure {
            ContentUnavailableView {
                Text(.changesFailed)
            } description: {
                Text(verbatim: failure.message)
            }
        } else if !model.isLoaded {
            ProgressView()
        } else if model.files.isEmpty {
            ContentUnavailableView {
                Text(.changesEmpty)
            }
        }
    }
}

private struct ReviewBar: View {
    let commentCount: Int
    let finish: () -> Void

    var body: some View {
        HStack {
            Text(hasComments ? .changesComments(commentCount) : .changesHint)
                .font(.mino.footnote)
                .foregroundStyle(.mino.mutedForeground)
            Spacer()
            Button(action: finish) {
                Text(hasComments ? .changesSendComments : .changesCommit)
            }
            .buttonStyle(.minoPrimary)
            .accessibilityIdentifier(AccessibilityID.changesFinish)
        }
        .padding(.horizontal, Space.large)
        .padding(.vertical, Space.small)
    }

    private var hasComments: Bool { commentCount > 0 }
}

private struct CommentField: View {
    let line: UInt32
    let save: (String) -> Void
    @State private var text: String
    @FocusState private var isFocused: Bool

    init(line: UInt32, known: String, save: @escaping (String) -> Void) {
        self.line = line
        self.save = save
        _text = State(initialValue: known)
    }

    var body: some View {
        DockSurface {
            Text(.changesCommentOn(Int(line)))
                .font(.mino.footnoteMedium)
                .foregroundStyle(.mino.signal)
                .padding(.horizontal, Space.large)
                .padding(.top, Space.large)
                .padding(.bottom, Space.small)
            HStack(spacing: Space.small) {
                TextField(text: $text, axis: .vertical) {
                    Text(.changesCommentPrompt)
                }
                .font(.mino.body)
                .lineLimit(1...Self.maximumLines)
                .focused($isFocused)
                .accessibilityIdentifier(AccessibilityID.changesComment)
                Button(text.trimmed.isEmpty ? .changesCommentCancel : .changesCommentAdd) {
                    save(text)
                }
                .buttonStyle(.minoPrimary)
                .accessibilityIdentifier(AccessibilityID.changesCommentAdd)
            }
            .padding(.leading, Space.large)
            .padding([.trailing, .bottom], Space.small)
        }
        .task {
            isFocused = true
        }
    }

    private static let maximumLines = 4
}

#Preview {
    NavigationStack {
        ReviewView(session: SessionModel(ref: Sample.ref), scope: .uncommitted)
    }
    .environment(HomeModel())
    .environment(ComposersModel())
}
