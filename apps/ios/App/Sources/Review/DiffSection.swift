import DesignSystem
import MinoCore
import SwiftUI
import TranscriptUI
import UIKit

struct DiffSection: View {
    let file: DiffFile
    let model: ReviewModel

    var body: some View {
        Section {
            if file.hunks.isEmpty {
                Text(.changesNoDiff)
                    .font(.mino.footnote)
                    .foregroundStyle(.mino.mutedForeground)
                    .padding(Space.large)
            }
            ForEach(file.hunks) { hunk in
                if hunk.hiddenBefore > 0 {
                    Text(.changesHidden(Int(hunk.hiddenBefore)))
                        .font(.mino.footnote)
                        .foregroundStyle(.mino.subtleForeground)
                        .padding(.vertical, Space.small)
                        .frame(maxWidth: .infinity)
                        .background(.mino.card)
                }
                ForEach(hunk.lines) { line in
                    ReviewLine(file: file, line: line, model: model)
                }
            }
            Color.clear
                .frame(height: Space.extraLarge)
        } header: {
            FileHeader(file: file, model: model)
        }
    }
}

private struct ReviewLine: View {
    let file: DiffFile
    let line: DiffLine
    let model: ReviewModel

    var body: some View {
        if let anchor = LineAnchor(file: file.path, line: line) {
            Button {
                model.target = anchor
            } label: {
                DiffLineView(line: line)
                    .overlay {
                        if model.target == anchor {
                            Rectangle()
                                .strokeBorder(.mino.foreground)
                        }
                    }
            }
            .buttonStyle(.plain)
            .id(anchor)
            .accessibilityValue(Text(kind))
            .accessibilityHint(Text(.changesCommentHint))
            .accessibilityIdentifier(AccessibilityID.changesLine)
            if let comment = model.comments[anchor], model.target != anchor {
                CommentRow(comment: comment)
            }
        }
    }

    private var kind: LocalizedStringResource {
        switch line.kind {
        case .context:
            .changesLineContext
        case .added:
            .changesLineAdded
        case .removed:
            .changesLineRemoved
        }
    }
}

private struct FileHeader: View {
    let file: DiffFile
    let model: ReviewModel
    @State private var isReverting = false

    var body: some View {
        HStack(spacing: Space.small) {
            Text(verbatim: FilePath.name(file.path))
                .font(.mino.calloutMedium)
                .layoutPriority(1)
            Text(verbatim: FilePath.folder(file.path))
                .font(.mino.footnote)
                .foregroundStyle(.mino.mutedForeground)
                .truncationMode(.head)
            Spacer(minLength: Space.small)
            LineCounts(added: file.added, removed: file.removed)
            Menu {
                Button(.changesCopyPath, systemImage: "doc.on.doc") {
                    UIPasteboard.general.string = file.path
                }
                if model.scope == .uncommitted {
                    Button(
                        .changesRevert,
                        systemImage: "arrow.uturn.backward",
                        role: .destructive,
                    ) {
                        isReverting = true
                    }
                }
            } label: {
                Image(systemName: "ellipsis")
                    .foregroundStyle(.mino.mutedForeground)
                    .frame(width: TouchTarget.minimum, height: TouchTarget.minimum)
                    .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Text(.changesFileMenu))
            .accessibilityIdentifier(AccessibilityID.changesFileMenu)
        }
        .lineLimit(1)
        .padding(.leading, Space.large)
        .frame(minHeight: TouchTarget.minimum)
        .background(.mino.background)
        .overlay(alignment: .bottom) {
            Hairline()
        }
        .confirmationDialog(
            Text(.changesRevertTitle(FilePath.name(file.path))),
            isPresented: $isReverting,
            titleVisibility: .visible,
        ) {
            Button(.changesRevert, role: .destructive) {
                Task {
                    await model.revert(file)
                }
            }
            .accessibilityIdentifier(AccessibilityID.changesRevert)
        } message: {
            Text(.changesRevertDetail)
        }
    }
}

private struct CommentRow: View {
    let comment: ReviewComment

    var body: some View {
        Text(verbatim: comment.text)
            .font(.mino.callout)
            .padding(Space.medium)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(.mino.raised, in: .rect(cornerRadius: Radius.large))
            .overlay {
                RoundedRectangle(cornerRadius: Radius.large)
                    .strokeBorder(.mino.signal)
            }
            .padding(.leading, Space.section + Space.small)
            .padding(.trailing, Space.medium)
            .padding(.vertical, Space.small)
    }
}

#Preview {
    ScrollView {
        DiffSection(
            file: Sample.diffFile,
            model: ReviewModel(session: SessionModel(ref: Sample.ref), scope: .uncommitted),
        )
    }
}
