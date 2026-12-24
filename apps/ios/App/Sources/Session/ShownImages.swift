import DesignSystem
import MinoCore
import QuickLook
import SwiftUI

struct ShownImages: View {
    let images: [ShownImage]
    @State private var viewed: URL?

    var body: some View {
        VStack(alignment: .leading, spacing: Space.medium) {
            ForEach(rows, id: \.first?.id) { row in
                PictureRow(ratios: row.map(\.ratio)) {
                    ForEach(row, id: \.id) { image in
                        ShownPicture(image: image, viewed: $viewed)
                    }
                }
            }
        }
        .quickLookPreview($viewed)
    }

    private var rows: [[ShownImage]] {
        let isReadableSideBySide = images.map(\.ratio).reduce(0, +) <= Self.widestRow
        return isReadableSideBySide ? [images] : images.map { [$0] }
    }

    private static let widestRow = 2.5
}

private struct PictureRow: Layout {
    let ratios: [Double]

    func sizeThatFits(
        proposal: ProposedViewSize,
        subviews: Subviews,
        cache: inout Void,
    ) -> CGSize {
        let width = proposal.replacingUnspecifiedDimensions().width
        let sizes = zip(subviews, widths(in: width))
            .map { subview, width in
                subview.sizeThatFits(ProposedViewSize(width: width, height: nil))
            }
        return CGSize(width: width, height: sizes.map(\.height).max() ?? 0)
    }

    func placeSubviews(
        in bounds: CGRect,
        proposal: ProposedViewSize,
        subviews: Subviews,
        cache: inout Void,
    ) {
        var left = bounds.minX
        for (subview, width) in zip(subviews, widths(in: bounds.width)) {
            subview.place(
                at: CGPoint(x: left, y: bounds.minY),
                proposal: ProposedViewSize(width: width, height: nil),
            )
            left += width + Space.small
        }
    }

    private func widths(in width: CGFloat) -> [CGFloat] {
        let gaps = Space.small * CGFloat(ratios.count - 1)
        let height = min((width - gaps) / ratios.reduce(0, +), Self.maxHeight)
        return ratios.map { $0 * height }
    }

    private static let maxHeight = 360.0
}

private struct ShownPicture: View {
    let image: ShownImage
    @Binding var viewed: URL?
    @State private var picture: Picture?
    @State private var isMissing = false
    @Environment(SessionModel.self) private var session

    var body: some View {
        VStack(alignment: .leading, spacing: Space.extraSmall) {
            Button {
                viewed = picture?.file
            } label: {
                Color.mino.muted
                    .aspectRatio(image.ratio, contentMode: .fit)
                    .overlay {
                        if let picture {
                            Image(uiImage: picture.thumbnail)
                                .resizable()
                        } else if isMissing {
                            Image(systemName: "photo.badge.exclamationmark")
                                .foregroundStyle(.mino.mutedForeground)
                        }
                    }
                    .clipShape(.rect(cornerRadius: Radius.large))
                    .overlay {
                        RoundedRectangle(cornerRadius: Radius.large)
                            .strokeBorder(.mino.border)
                    }
            }
            .buttonStyle(.plain)
            .disabled(picture == nil)
            .accessibilityLabel(Text(verbatim: image.caption))
            .accessibilityIdentifier(AccessibilityID.transcriptImage)
            Text(verbatim: image.caption)
                .font(.mino.footnote)
                .foregroundStyle(.mino.mutedForeground)
                .lineLimit(2)
                .accessibilityHidden(true)
        }
        .task(id: session.isLoaded) {
            guard picture == nil else { return }
            picture = await session.picture(image)
            isMissing = picture == nil
        }
    }
}

extension ShownImage {
    var ratio: Double {
        Double(max(width, 1)) / Double(max(height, 1))
    }
}

#Preview {
    ShownImages(images: Sample.images)
        .padding(Space.large)
        .environment(SessionModel(ref: Sample.ref))
}
