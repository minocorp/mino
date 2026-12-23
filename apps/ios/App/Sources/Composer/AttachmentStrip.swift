import DesignSystem
import MinoCore
import SwiftUI

struct AttachmentStrip: View {
    let composer: ComposerModel

    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: Space.small) {
                ForEach(composer.attachments) { attachment in
                    AttachmentTile(attachment: attachment) {
                        composer.remove(attachment)
                    }
                }
            }
            .padding(Space.small)
        }
        .scrollIndicators(.hidden)
    }
}

private struct AttachmentTile: View {
    let attachment: ComposerAttachment
    let remove: () -> Void

    var body: some View {
        AttachmentPicture(attachment: attachment)
            .overlay {
                if attachment.uploaded == nil {
                    ZStack {
                        Color.mino.scrim
                        ProgressView()
                    }
                }
            }
            .clipShape(.rect(cornerRadius: Radius.large))
            .overlay {
                RoundedRectangle(cornerRadius: Radius.large)
                    .strokeBorder(.mino.input)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(verbatim: attachment.name))
            .overlay(alignment: .topTrailing) {
                Button(action: remove) {
                    Image(systemName: "xmark.circle.fill")
                        .symbolRenderingMode(.palette)
                        .foregroundStyle(.mino.primaryForeground, .mino.primary)
                        .frame(width: TouchTarget.minimum, height: TouchTarget.minimum)
                        .contentShape(.rect)
                }
                .offset(x: Self.reach, y: -Self.reach)
                .accessibilityLabel(Text(.composerRemove(attachment.name)))
                .accessibilityIdentifier(AccessibilityID.composerRemove)
            }
    }

    private static let reach: CGFloat = 14
}

private struct AttachmentPicture: View {
    let attachment: ComposerAttachment

    var body: some View {
        if let thumbnail = attachment.thumbnail {
            Image(uiImage: thumbnail)
                .resizable()
                .scaledToFill()
                .frame(width: Self.side, height: Self.side)
        } else {
            HStack(spacing: Space.small) {
                Image(systemName: "doc")
                    .foregroundStyle(.mino.mutedForeground)
                Text(verbatim: attachment.name)
                    .font(.mino.footnote)
                    .lineLimit(1)
                    .truncationMode(.middle)
                    .frame(maxWidth: Self.nameWidth)
            }
            .padding(.horizontal, Space.large)
            .frame(height: Self.side)
            .background(.mino.muted)
        }
    }

    private static let side: CGFloat = 64
    private static let nameWidth: CGFloat = 160
}

#Preview {
    AttachmentStrip(composer: ComposerModel(draftKey: "preview"))
}
