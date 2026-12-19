import Foundation
import MinoCore

struct DraftFile: Identifiable, Equatable {
    enum State: Equatable {
        case uploading
        case uploaded(host: String, attachment: Attachment)
    }

    let id: String
    let name: String
    let mediaType: String
    var data: Data?
    var state: State

    var isImage: Bool {
        mediaType.hasPrefix("image/")
    }

    init(id: String, name: String, mediaType: String, data: Data?, state: State) {
        self.id = id
        self.name = name
        self.mediaType = mediaType
        self.data = data
        self.state = state
    }

    init(attachment: Attachment, host: String) {
        self.init(
            id: attachment.id,
            name: attachment.name,
            mediaType: attachment.mediaType,
            data: nil,
            state: .uploaded(host: host, attachment: attachment),
        )
    }
}

struct ComposerDraft: Equatable {
    var text = ""
    var files: [DraftFile] = []
    var choice: ModelChoice?
}

nonisolated private struct StoredDraft: Codable, Sendable {
    let text: String
    let files: [StoredAttachment]
    let choice: StoredChoice?
}

@Observable
final class DraftBook {
    static let newSession = "new"

    private var drafts: [String: ComposerDraft] = DraftBook.load()
    @ObservationIgnored private var saving: Task<Void, Never>?

    func draft(_ key: String) -> ComposerDraft {
        drafts[key] ?? ComposerDraft()
    }

    func update(_ key: String, _ change: (inout ComposerDraft) -> Void) {
        var draft = draft(key)
        change(&draft)
        drafts[key] = draft
        scheduleSave()
    }

    func take(_ key: String) -> ComposerDraft {
        let taken = draft(key)
        update(key) { draft in
            draft.text = ""
            draft.files = []
        }
        return taken
    }

    func giveBack(_ key: String, text: String, files: [DraftFile]) {
        update(key) { draft in
            draft.text = [text, draft.text].filter { !$0.isEmpty }.joined(separator: "\n\n")
            draft.files = files + draft.files
        }
    }

    func giveBack(_ key: String, draft: Draft, host: String) {
        giveBack(
            key,
            text: draft.text,
            files: draft.attachments.map { DraftFile(attachment: $0, host: host) },
        )
    }

    private func scheduleSave() {
        saving?.cancel()
        saving = Task {
            try? await Task.sleep(for: Self.saveAfter)
            guard !Task.isCancelled else { return }
            save()
        }
    }

    private func save() {
        let stored = drafts.compactMapValues { draft -> StoredDraft? in
            let files = draft.files.compactMap { file -> StoredAttachment? in
                guard case .uploaded(let host, let attachment) = file.state else { return nil }
                return StoredAttachment(
                    host: host,
                    id: attachment.id,
                    name: attachment.name,
                    mediaType: attachment.mediaType,
                )
            }
            guard !draft.text.isEmpty || !files.isEmpty || draft.choice != nil else { return nil }
            return StoredDraft(text: draft.text, files: files, choice: draft.choice?.stored)
        }
        Preferences.set(stored, for: .drafts)
    }

    private static func load() -> [String: ComposerDraft] {
        let stored = Preferences.value(.drafts, as: [String: StoredDraft].self) ?? [:]
        return stored.mapValues { draft in
            ComposerDraft(
                text: draft.text,
                files: draft.files.map { file in
                    DraftFile(
                        attachment: Attachment(
                            id: file.id,
                            name: file.name,
                            mediaType: file.mediaType,
                        ),
                        host: file.host,
                    )
                },
                choice: draft.choice.flatMap(ModelChoice.init(stored:)),
            )
        }
    }

    private static let saveAfter = Duration.milliseconds(400)
}

extension SessionRef {
    var draftKey: String {
        "\(computer.rawValue)/\(session.rawValue)"
    }
}
