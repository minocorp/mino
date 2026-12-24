import Foundation
import MinoCore
import UIKit

nonisolated struct Picture: Sendable {
    let file: URL
    let thumbnail: UIImage

    @concurrent
    static func load(
        _ image: ShownImage,
        from read: @Sendable () async throws(CoreError) -> Data,
    ) async -> Self? {
        let file = file(of: image)
        if !FileManager.default.fileExists(atPath: file.path) {
            guard let data = try? await read() else { return nil }
            let folder = file.deletingLastPathComponent()
            try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            guard (try? data.write(to: file, options: .atomic)) != nil else { return nil }
        }
        guard let thumbnail = await thumbnail(of: file, image) else { return nil }
        return Self(file: file, thumbnail: thumbnail)
    }

    private static func thumbnail(of file: URL, _ image: ShownImage) async -> UIImage? {
        let size = CGSize(width: Int(image.width), height: Int(image.height))
        let scale = min(1, thumbnailSide / max(size.width, size.height, 1))
        return await UIImage(contentsOfFile: file.path)?
            .byPreparingThumbnail(
                ofSize: CGSize(width: size.width * scale, height: size.height * scale)
            )
    }

    private static func file(of image: ShownImage) -> URL {
        let type = image.mediaType.replacing("image/", with: "")
        return URL.cachesDirectory
            .appending(path: "images")
            .appending(path: "\(image.id).\(type)")
    }

    private static let thumbnailSide = 1_400.0
}
