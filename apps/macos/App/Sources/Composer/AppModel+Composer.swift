import AppKit
import Foundation
import MinoCore
import OSLog
import UniformTypeIdentifiers

extension AppModel {
    func attach(_ drop: ComposerDrop, to key: String, host: ComputerID) {
        let picked: [DraftFile]
        switch drop {
        case .urls(let urls):
            picked = urls.compactMap(pickedFile)
        case .image(let data):
            picked = [
                DraftFile(
                    id: UUID().uuidString,
                    name: String(localized: .pastedImage),
                    mediaType: Self.pngType,
                    data: data,
                    state: .uploading,
                )
            ]
        }
        guard !picked.isEmpty else { return }
        drafts.update(key) { $0.files += picked }
        for file in picked {
            Task { await upload(file, in: key, to: host) }
        }
    }

    func uploaded(
        _ files: [DraftFile],
        to host: ComputerID,
    ) async throws(CoreError) -> [Attachment] {
        guard let store else { throw .Offline }
        var attachments: [Attachment] = []
        for file in files {
            if case .uploaded(let known, let attachment) = file.state, known == host.rawValue {
                attachments.append(attachment)
                continue
            }
            let data = try await content(of: file)
            attachments.append(
                try await store.upload(
                    Upload(name: file.name, mediaType: file.mediaType, data: data),
                    to: host,
                )
            )
        }
        return attachments
    }

    func thumbnail(of file: DraftFile) async -> NSImage? {
        if let known = thumbnails.object(forKey: file.id as NSString) {
            return known
        }
        do throws(CoreError) {
            let image = NSImage(data: try await content(of: file))
            if let image {
                thumbnails.setObject(image, forKey: file.id as NSString)
            }
            return image
        } catch {
            return nil
        }
    }

    func catalogs(on host: ComputerID, project: String?) async -> [AgentCatalog] {
        guard let store else { return [] }
        do throws(CoreError) {
            return try await store.agents(for: project, on: host)
        } catch {
            Logger.app.error("agents failed: \(String(describing: error), privacy: .private)")
            return []
        }
    }

    func searchFiles(_ query: String, in root: FilesRoot, on host: ComputerID) async -> [FileMatch]
    {
        guard let store else { return [] }
        do throws(CoreError) {
            return try await store.searchFiles(query, in: root, on: host)
        } catch {
            return []
        }
    }

    private func content(of file: DraftFile) async throws(CoreError) -> Data {
        if let data = file.data {
            return data
        }
        guard let store, case .uploaded(let host, let attachment) = file.state else {
            throw .Offline
        }
        return try await store.readUpload(attachment.id, on: ComputerID(rawValue: host))
    }

    private func pickedFile(_ url: URL) -> DraftFile? {
        let name = url.lastPathComponent
        let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        guard size <= Self.maxUpload else {
            toasts.show(String(localized: .uploadTooLarge(name)))
            return nil
        }
        guard let data = try? Data(contentsOf: url) else {
            toasts.show(String(localized: .uploadUnreadable(name)))
            return nil
        }
        let type =
            UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? Self.unknownType
        return DraftFile(
            id: UUID().uuidString,
            name: name,
            mediaType: type,
            data: data,
            state: .uploading,
        )
    }

    private func upload(_ file: DraftFile, in key: String, to host: ComputerID) async {
        do throws(CoreError) {
            guard let store, let data = file.data else { throw .Offline }
            let upload = Upload(name: file.name, mediaType: file.mediaType, data: data)
            let attachment = try await store.upload(upload, to: host)
            drafts.update(key) { draft in
                guard let index = draft.files.firstIndex(where: { $0.id == file.id }) else {
                    return
                }
                draft.files[index].state = .uploaded(host: host.rawValue, attachment: attachment)
            }
        } catch {
            drafts.update(key) { $0.files.removeAll { $0.id == file.id } }
            toasts.fail(error)
        }
    }

    private static let maxUpload = 10 * 1024 * 1024
    private static let unknownType = "application/octet-stream"
    private static let pngType = "image/png"
}
