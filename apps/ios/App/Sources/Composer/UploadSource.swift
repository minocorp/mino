import MinoCore
import OSLog
import PhotosUI
import SwiftUI
import UIKit
import UniformTypeIdentifiers

nonisolated enum UploadError: Error, Sendable, Equatable {
    case fileTooLarge(name: String)
    case unreadable
}

nonisolated struct LoadedUploads: Sendable {
    let uploads: [Upload]
    let oversized: [String]
}

nonisolated enum UploadSource {
    static let maximumFileBytes = 10 * 1_024 * 1_024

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
        guard let jpeg = resized.jpegData(compressionQuality: quality),
            jpeg.count <= maximumFileBytes
        else { return nil }
        return Upload(name: photoName, mediaType: photoType, data: jpeg)
    }

    @concurrent
    static func files(_ urls: [URL]) async -> LoadedUploads {
        var uploads: [Upload] = []
        var oversized: [String] = []
        for url in urls {
            do throws(UploadError) {
                uploads.append(try readFile(at: url))
            } catch {
                switch error {
                case .fileTooLarge(let name):
                    oversized.append(name)
                case .unreadable:
                    break
                }
            }
        }
        return LoadedUploads(uploads: uploads, oversized: oversized)
    }

    static func readFile(at url: URL) throws(UploadError) -> Upload {
        let isScoped = url.startAccessingSecurityScopedResource()
        defer {
            if isScoped {
                url.stopAccessingSecurityScopedResource()
            }
        }
        let name = url.lastPathComponent
        if let size = fileSize(at: url), size > maximumFileBytes {
            throw .fileTooLarge(name: name)
        }
        let data: Data
        do {
            data = try Data(contentsOf: url)
        } catch {
            Logger.app.error(
                "file failed to load: \(String(describing: error), privacy: .private)"
            )
            throw .unreadable
        }
        guard data.count <= maximumFileBytes else {
            throw .fileTooLarge(name: name)
        }
        return Upload(name: name, mediaType: mediaType(of: url), data: data)
    }

    private static func fileSize(at url: URL) -> Int? {
        try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize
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
