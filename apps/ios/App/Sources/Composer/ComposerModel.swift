import Foundation
import MinoCore

@Observable
final class ComposerModel {
    var text: String {
        didSet {
            UserDefaults.standard.set(text.isEmpty ? nil : text, forKey: draftKey)
        }
    }
    var choice: ModelChoice?
    var failure: CoreError?
    private(set) var attachments: [ComposerAttachment] = []
    @ObservationIgnored private let draftKey: String

    init(draftKey: String) {
        self.draftKey = draftKey
        text = UserDefaults.standard.string(forKey: draftKey) ?? ""
    }

    var isEmpty: Bool {
        text.trimmed.isEmpty && attachments.isEmpty
    }

    var canSend: Bool {
        !isEmpty && choice != nil && attachments.allSatisfy { $0.uploaded != nil }
    }

    func adopt(_ choice: ModelChoice?, catalogs: [AgentCatalog]) {
        guard self.choice == nil || self.choice?.agent != choice?.agent else { return }
        self.choice = ModelChoices.starting(in: catalogs, last: choice) ?? choice
    }

    func take() -> Draft {
        let draft = Draft(text: text.trimmed, attachments: attachments.compactMap(\.uploaded))
        text = ""
        attachments = []
        return draft
    }

    func restore(_ draft: Draft, attachments preserved: [ComposerAttachment] = []) {
        guard !draft.text.isEmpty || !draft.attachments.isEmpty || !preserved.isEmpty else {
            return
        }
        text = text.isEmpty ? draft.text : draft.text + "\n\n" + text
        let restored =
            preserved.isEmpty
            ? draft.attachments.map(ComposerAttachment.init(uploaded:))
            : preserved
        attachments = restored + attachments
    }

    func remove(_ attachment: ComposerAttachment) {
        attachments.removeAll { $0.id == attachment.id }
    }

    func attach(_ uploads: [Upload], to target: ComposerTarget, store: HomeStore?) async {
        let added = uploads.map(ComposerAttachment.init(source:))
        attachments += added
        await upload(added, to: target, store: store)
    }

    func move(to target: ComposerTarget, store: HomeStore?) async {
        attachments.removeAll { $0.source == nil }
        for index in attachments.indices {
            attachments[index].uploaded = nil
        }
        await upload(attachments, to: target, store: store)
    }

    private func upload(
        _ waiting: [ComposerAttachment],
        to target: ComposerTarget,
        store: HomeStore?,
    ) async {
        guard let store else { return }
        for attachment in waiting {
            guard let source = attachment.source else { continue }
            do throws(CoreError) {
                let uploaded = try await store.upload(source, to: target.computer)
                finish(attachment, with: uploaded)
            } catch {
                remove(attachment)
                failure = error
            }
        }
    }

    private func finish(_ attachment: ComposerAttachment, with uploaded: Attachment) {
        guard let index = attachments.firstIndex(where: { $0.id == attachment.id }) else { return }
        attachments[index].uploaded = uploaded
    }
}

struct ComposerTarget: Equatable {
    let computer: ComputerID
    let project: String?
    let files: FilesRoot?
}
