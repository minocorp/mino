import MinoCore
import OSLog
import PhotosUI
import SwiftUI
import UIKit
import UniformTypeIdentifiers

nonisolated enum UploadSource {
    static func photos(_ items: [PhotosPickerItem]) async -> [Upload] {
        var uploads: [Upload] = []
        for item in items {
            do {
                guard let data = try await item.loadTransferable(type: Data.self),
                    let upload = await photo(data)
                else { continue }
                uploads.append(upload)
            } catch {
                Logger.app.error(
                    "photo failed to load: \(String(describing: error), privacy: .private)"
                )
            }
        }
        return uploads
    }

    @concurrent
    static func photo(_ data: Data) async -> Upload? {
        guard let image = UIImage(data: data) else { return nil }
        let scale = min(1, longestSide / max(image.size.width, image.size.height))
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        let resized = image.preparingThumbnail(of: size) ?? image
        guard let jpeg = resized.jpegData(compressionQuality: quality) else { return nil }
        return Upload(name: photoName, mediaType: photoType, data: jpeg)
    }

    @concurrent
    static func files(_ urls: [URL]) async -> [Upload] {
        urls.compactMap { url in
            let isScoped = url.startAccessingSecurityScopedResource()
            defer {
                if isScoped {
                    url.stopAccessingSecurityScopedResource()
                }
            }
            do {
                return Upload(
                    name: url.lastPathComponent,
                    mediaType: mediaType(of: url),
                    data: try Data(contentsOf: url),
                )
            } catch {
                Logger.app.error(
                    "file failed to load: \(String(describing: error), privacy: .private)"
                )
                return nil
            }
        }
    }

    private static func mediaType(of url: URL) -> String {
        UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? unknownType
    }

    private static let photoName = "photo.jpg"
    private static let photoType = "image/jpeg"
    private static let unknownType = "application/octet-stream"
    private static let longestSide: CGFloat = 2048
    private static let quality: CGFloat = 0.8
}
