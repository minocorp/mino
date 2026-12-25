import Foundation
import MinoCore
import Testing

@testable import Mino

struct ComposerModelTests {
    @Test func `empty composer cannot send even with a model choice`() {
        let model = makeComposer()
        model.choice = makeChoice()

        #expect(model.isEmpty)
        #expect(!model.canSend)
    }

    @Test func `text-only composer requires a model choice to send`() {
        let model = makeComposer()
        model.text = "Fix the redirect"

        #expect(!model.canSend)

        model.choice = makeChoice()
        #expect(model.canSend)
    }

    @Test func `attachment-only composer can send once uploaded`() {
        let model = makeComposer()
        model.choice = makeChoice()
        let uploaded = Attachment(id: "a1", name: "photo.jpg", mediaType: "image/jpeg")

        model.restore(Draft(text: "", attachments: [uploaded]))

        #expect(!model.isEmpty)
        #expect(model.canSend)
    }

    @Test func `pending attachment blocks sending until upload finishes`() {
        let model = makeComposer()
        model.choice = makeChoice()
        let pending = ComposerAttachment(
            source: Upload(name: "notes.txt", mediaType: "text/plain", data: Data("hi".utf8))
        )

        model.restore(Draft(text: "Check this", attachments: []), attachments: [pending])

        #expect(!model.canSend)
    }

    @Test func `restoring preserved attachments keeps source data across failed starts`() throws {
        let model = makeComposer()
        let upload = Upload(name: "spec.txt", mediaType: "text/plain", data: Data("spec".utf8))
        var original = ComposerAttachment(source: upload)
        original.uploaded = Attachment(id: "a1", name: "spec.txt", mediaType: "text/plain")
        model.restore(Draft(text: "Start task", attachments: []), attachments: [original])

        let preserved = model.attachments
        let taken = model.take()
        model.restore(taken, attachments: preserved)

        let restored = try #require(model.attachments.first)
        #expect(model.text == "Start task")
        #expect(restored.source?.data == upload.data)
        #expect(restored.uploaded?.id == "a1")
    }

    @Test func `reading a file over the upload limit throws fileTooLarge`() throws {
        let url = FileManager.default.temporaryDirectory
            .appending(path: "mino-oversized-\(UUID().uuidString).bin")
        FileManager.default.createFile(atPath: url.path(percentEncoded: false), contents: nil)
        defer { try? FileManager.default.removeItem(at: url) }
        let handle = try FileHandle(forWritingTo: url)
        try handle.truncate(atOffset: UInt64(UploadSource.maximumFileBytes + 1))
        try handle.close()

        #expect(throws: UploadError.fileTooLarge(name: url.lastPathComponent)) {
            try UploadSource.readFile(at: url)
        }
    }

    private func makeComposer() -> ComposerModel {
        let key = "test.composer.\(UUID().uuidString)"
        let model = ComposerModel(draftKey: key)
        model.text = ""
        return model
    }

    private func makeChoice() -> ModelChoice {
        ModelChoice(agent: .claude, model: "opus", effort: "high")
    }
}
