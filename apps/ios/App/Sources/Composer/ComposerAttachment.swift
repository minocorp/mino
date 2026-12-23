import MinoCore
import UIKit

struct ComposerAttachment: Identifiable {
    let id = UUID()
    let name: String
    let thumbnail: UIImage?
    let source: Upload?
    var uploaded: Attachment?

    init(source: Upload) {
        name = source.name
        thumbnail = source.mediaType.hasPrefix(Self.imagePrefix) ? UIImage(data: source.data) : nil
        self.source = source
    }

    init(uploaded: Attachment) {
        name = uploaded.name
        thumbnail = nil
        source = nil
        self.uploaded = uploaded
    }

    private static let imagePrefix = "image/"
}
