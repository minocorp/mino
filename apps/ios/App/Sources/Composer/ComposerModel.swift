import Foundation
import MinoCore
import OSLog
import PhotosUI
import SwiftUI
import UIKit

@Observable
final class ComposerModel {
    var text = ""
    var choice: ModelChoice?
    private(set) var attachments: [Attachment] = []
    private(set) var uploading = 0
    private(set) var failure: CoreError?

    var canSend: Bool {
        !text.trimmed.isEmpty && uploading == 0 && choice != nil
    }

    func adopt(_ choice: ModelChoice?, catalogs: [AgentCatalog]) {
        guard self.choice == nil || self.choice?.agent != choice?.agent else { return }
        self.choice = ModelChoices.starting(in: catalogs, last: choice) ?? choice
    }

    func take() -> Draft {
        let draft = Draft(text: text.trimmed, attachments: attachments)
        text = ""
        attachments = []
        return draft
    }

    func restore(_ draft: Draft) {
        guard !draft.text.isEmpty || !draft.attachments.isEmpty else { return }
        text = text.isEmpty ? draft.text : draft.text + "\n\n" + text
        attachments = draft.attachments + attachments
    }

    func remove(_ attachment: Attachment) {
        attachments.removeAll { $0.id == attachment.id }
    }

    func attach(_ items: [PhotosPickerItem], store: HomeStore, computer: ComputerID) async {
        uploading += items.count
        for item in items {
            defer { uploading -= 1 }
            guard let upload = await Photo.upload(from: item) else { continue }
            do throws(CoreError) {
                let attachment = try await store.upload(upload, to: computer)
                attachments.append(attachment)
            } catch {
                failure = error
            }
        }
    }
}

nonisolated enum Photo {
    static func upload(from item: PhotosPickerItem) async -> Upload? {
        let data: Data?
        do {
            data = try await item.loadTransferable(type: Data.self)
        } catch {
            Logger.app.error("photo failed to load: \(error.localizedDescription)")
            return nil
        }
        guard let data, let jpeg = await jpeg(from: data) else { return nil }
        return Upload(name: fileName, mediaType: mediaType, data: jpeg)
    }

    @concurrent
    private static func jpeg(from data: Data) async -> Data? {
        guard let image = UIImage(data: data) else { return nil }
        let scale = min(1, longestSide / max(image.size.width, image.size.height))
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        let resized = image.preparingThumbnail(of: size) ?? image
        return resized.jpegData(compressionQuality: quality)
    }

    private static let fileName = "photo.jpg"
    private static let mediaType = "image/jpeg"
    private static let longestSide: CGFloat = 2048
    private static let quality: CGFloat = 0.8
}

enum ModelChoices {
    static func model(for choice: ModelChoice?, in catalogs: [AgentCatalog]) -> Model? {
        guard let choice else { return nil }
        let catalog = catalogs.first { $0.agent == choice.agent }
        return catalog?.models.first { $0.id == choice.model }
    }

    static func choose(_ model: Model, agent: Agent, effort: String?) -> ModelChoice {
        ModelChoice(agent: agent, model: model.id, effort: fit(model, effort))
    }

    static func starting(in catalogs: [AgentCatalog], last: ModelChoice?) -> ModelChoice? {
        if let last, let known = model(for: last, in: catalogs) {
            return choose(known, agent: last.agent, effort: last.effort)
        }
        guard let catalog = catalogs.first(where: { !$0.models.isEmpty }) else { return nil }
        guard let model = catalog.models.first(where: \.isDefault) ?? catalog.models.first else {
            return nil
        }
        return choose(model, agent: catalog.agent, effort: nil)
    }

    private static func fit(_ model: Model, _ effort: String?) -> String? {
        let wanted = effort ?? model.defaultEffort ?? usualEffort
        return model.efforts.contains(wanted) ? wanted : model.efforts.last
    }

    private static let usualEffort = "high"
}
