import DesignSystem
import MinoCore
import SwiftUI

struct AttachmentRow: View {
    let files: [DraftFile]
    let host: ComputerID
    let remove: (DraftFile) -> Void

    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: Space.small) {
                ForEach(files) { file in
                    AttachmentThumb(file: file)
                        .overlay(alignment: .topTrailing) {
                            RemoveBadge(name: file.name) { remove(file) }
                                .offset(x: Space.extraSmall + 2, y: -Space.extraSmall - 2)
                        }
                }
            }
            .padding(.horizontal, Space.large)
            .padding(.top, Space.medium)
        }
        .scrollIndicators(.never)
    }
}

private struct RemoveBadge: View {
    let name: String
    let remove: () -> Void

    var body: some View {
        Button(action: remove) {
            Image(systemName: "xmark")
                .font(.system(size: Self.symbol, weight: .semibold))
                .frame(width: Self.side, height: Self.side)
                .foregroundStyle(.mino.secondaryForeground)
                .background(.mino.secondary, in: .circle)
                .overlay {
                    Circle()
                        .strokeBorder(.mino.border)
                }
        }
        .buttonStyle(.plain)
        .help(Text(.attachmentRemove(name)))
        .accessibilityLabel(Text(.attachmentRemove(name)))
    }

    private static let side: CGFloat = 18
    private static let symbol: CGFloat = 8
}

struct AttachmentThumb: View {
    let file: DraftFile
    @Environment(AppModel.self) private var app
    @State private var image: NSImage?
    @State private var hasFailed = false

    var body: some View {
        Group {
            if file.isImage {
                ZStack {
                    Color.mino.muted
                    if let image {
                        Image(nsImage: image)
                            .resizable()
                            .scaledToFill()
                    } else if hasFailed {
                        Image(systemName: "photo")
                            .foregroundStyle(.mino.mutedForeground)
                    }
                }
                .frame(width: Self.side, height: Self.side)
                .clipShape(.rect(cornerRadius: Radius.large))
            } else {
                HStack(spacing: Space.small) {
                    Image(systemName: "doc")
                        .foregroundStyle(.mino.primary)
                    Text(verbatim: file.name)
                        .lineLimit(1)
                }
                .padding(.horizontal, Space.medium)
                .frame(maxWidth: Self.fileWidth, minHeight: Self.side)
                .fixedSize()
                .background(.mino.muted, in: .rect(cornerRadius: Radius.large))
            }
        }
        .overlay {
            if file.state == .uploading {
                Spinner()
            }
        }
        .help(Text(verbatim: file.name))
        .task(id: file.id) {
            guard file.isImage else { return }
            image = await app.thumbnail(of: file)
            hasFailed = image == nil
        }
    }

    private static let side: CGFloat = 56
    private static let fileWidth: CGFloat = 192
}
