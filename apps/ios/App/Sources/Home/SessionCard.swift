import DesignSystem
import MinoCore
import SwiftUI
import TranscriptUI

struct SessionCard: View {
    let item: InboxItem

    var body: some View {
        VStack(alignment: .leading, spacing: Space.small) {
            CardCaption(item: item)
            if !item.preview.isEmpty {
                ProseText(markdown: item.preview, style: isQuestion ? .bodyMedium : .preview)
                    .lineLimit(isQuestion ? Self.questionLines : Self.previewLines)
                    .multilineTextAlignment(.leading)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            if item.changes != nil || item.isArchiveSuggested {
                CardFooter(changes: item.changes)
            }
        }
        .foregroundStyle(.mino.foreground)
        .padding(Space.large)
        .background(.mino.raised, in: .rect(cornerRadius: Radius.extraLarge))
        .overlay {
            RoundedRectangle(cornerRadius: Radius.extraLarge)
                .strokeBorder(.mino.border)
        }
        .contentShape(.rect(cornerRadius: Radius.extraLarge))
        .accessibilityElement(children: .combine)
    }

    private var isQuestion: Bool {
        item.tone == .question
    }

    private static let questionLines = 6
    private static let previewLines = 3
}

private struct CardCaption: View {
    let item: InboxItem

    var body: some View {
        HStack(spacing: Space.small) {
            if let tone = item.tone {
                StatusLabel(tone: tone)
            }
            Text(verbatim: item.session.title)
                .lineLimit(1)
            Spacer(minLength: Space.small)
            Group {
                if item.questionCount > 1 {
                    Text(.homeQuestions(item.questionCount))
                } else {
                    AgeText(date: item.updatedAt)
                }
            }
            .fixedSize()
        }
        .font(.mino.footnote)
        .foregroundStyle(.mino.mutedForeground)
    }
}

private struct CardFooter: View {
    let changes: ChangeTotals?

    var body: some View {
        HStack(spacing: Space.small) {
            if let changes {
                Text(.changesFiles(Int(changes.files)))
                    .foregroundStyle(.mino.mutedForeground)
                LineCounts(added: changes.added, removed: changes.removed)
            }
        }
        .font(.mino.footnote)
        .frame(minHeight: Space.large)
    }
}

#Preview {
    SessionCard(item: Sample.asking)
        .padding(Space.large)
}
