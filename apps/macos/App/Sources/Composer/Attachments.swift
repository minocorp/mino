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
                    AttachmentItem(file: file) {
                        remove(file)
                    }
                }
            }
            .padding(.horizontal, Space.medium)
            .padding(.top, Space.small + 2)
        }
        .scrollIndicators(.never)
    }
}

private struct AttachmentItem: View {
    let file: DraftFile
    let remove: () -> Void
    @State private var isHovered = false

    var body: some View {
        AttachmentThumb(file: file)
            .overlay(alignment: .topTrailing) {
                RemoveBadge(name: file.name, remove: remove)
                    .offset(x: Self.badgeOffset, y: -Self.badgeOffset)
                    .opacity(isHovered ? 1 : 0)
                    .allowsHitTesting(isHovered)
            }
            .onHover { isHovered = $0 }
            .animation(.snappy(duration: Self.hoverAnimation), value: isHovered)
    }

    private static let badgeOffset: CGFloat = 5
    private static let hoverAnimation = 0.12
}

private struct RemoveBadge: View {
    let name: String
    let remove: () -> Void

    var body: some View {
        Button(action: remove) {
            Image(systemName: "xmark")
                .font(.system(size: Self.symbol, weight: .semibold))
                .frame(width: Self.side, height: Self.side)
                .foregroundStyle(.mino.foreground)
                .background(.mino.popover, in: .circle)
                .overlay {
                    Circle()
                        .strokeBorder(.mino.border)
                }
        }
        .buttonStyle(.plain)
        .help(Text(.attachmentRemove(name)))
        .accessibilityLabel(Text(.attachmentRemove(name)))
    }

    private static let side: CGFloat = 16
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
                    if file.state == .uploading {
                        Color.black.opacity(Self.uploadScrim)
                        Spinner(side: Self.spinnerSide)
                    }
                }
                .frame(width: Self.imageSide, height: Self.imageSide)
                .clipShape(.rect(cornerRadius: Radius.large))
            } else {
                HStack(spacing: Space.extraSmall + 2) {
                    if file.state == .uploading {
                        Spinner(side: Self.spinnerSide)
                    } else {
                        Image(systemName: "doc")
                            .font(.system(size: Self.docIcon))
                            .foregroundStyle(.mino.primary)
                    }
                    Text(verbatim: file.name)
                        .font(.mino.caption)
                        .lineLimit(1)
                }
                .padding(.horizontal, Space.small + 2)
                .frame(maxWidth: Self.fileWidth, minHeight: Self.fileHeight)
                .fixedSize()
                .background(.mino.muted, in: .rect(cornerRadius: Radius.medium))
            }
        }
        .help(Text(verbatim: file.name))
        .task(id: file.id) {
            guard file.isImage else { return }
            image = await app.thumbnail(of: file)
            hasFailed = image == nil
        }
    }

    private static let imageSide: CGFloat = 40
    private static let fileHeight: CGFloat = 28
    private static let fileWidth: CGFloat = 180
    private static let docIcon: CGFloat = 12
    private static let spinnerSide: CGFloat = 12
    private static let uploadScrim = 0.45
}
