import CryptoKit
import Foundation
import Testing

@testable import SealedAlerts

struct OpenedAlertTests {
    @Test func `opening a sealed alert returns the matching computer and content`() throws {
        let key = SymmetricKey(size: .bits256)
        let other = SymmetricKey(size: .bits256)
        let message = try seal(
            session: "fix-login",
            title: "Build finished",
            body: "All checks passed.",
            using: key,
        )

        let opened = try #require(
            OpenedAlert(message: message, keys: ["studio": other, "mac": key])
        )

        #expect(opened.address == AlertAddress(computer: "mac", session: "fix-login"))
        #expect(opened.title == "Build finished")
        #expect(opened.body == "All checks passed.")
    }

    @Test func `opening with only a wrong key returns nil`() throws {
        let right = SymmetricKey(size: .bits256)
        let wrong = SymmetricKey(size: .bits256)
        let message = try seal(
            session: "fix-login",
            title: "Done",
            body: "Finished.",
            using: right,
        )

        let opened = OpenedAlert(message: message, keys: ["mac": wrong])

        #expect(opened == nil)
    }

    @Test func `tampered ciphertext is rejected`() throws {
        let key = SymmetricKey(size: .bits256)
        let message = try seal(
            session: "fix-login",
            title: "Done",
            body: "Finished.",
            using: key,
        )
        var raw = try #require(Data(base64Encoded: message))
        raw[raw.count - 1] ^= 0xFF
        let tampered = raw.base64EncodedString()

        let opened = OpenedAlert(message: tampered, keys: ["mac": key])

        #expect(opened == nil)
    }

    @Test(arguments: ["", "not-base64!!!", "AAAA"])
    func `empty and malformed payloads return nil`(payload: String) {
        let key = SymmetricKey(size: .bits256)

        let opened = OpenedAlert(message: payload, keys: ["mac": key])

        #expect(opened == nil)
    }

    @Test func `non-json encrypted payload returns nil`() throws {
        let key = SymmetricKey(size: .bits256)
        let sealed = try ChaChaPoly.seal(Data("plain text".utf8), using: key)
        let message = sealed.combined.base64EncodedString()

        let opened = OpenedAlert(message: message, keys: ["mac": key])

        #expect(opened == nil)
    }

    @Test func `alert address round-trips through notification userInfo`() {
        let address = AlertAddress(computer: "mac", session: "fix-login")

        let restored = AlertAddress(userInfo: address.userInfo)

        #expect(restored == address)
    }

    @Test func `alert address rejects incomplete userInfo`() {
        #expect(AlertAddress(userInfo: ["computer": "mac"]) == nil)
        #expect(AlertAddress(userInfo: ["session": "fix-login"]) == nil)
    }

    private func seal(
        session: String,
        title: String,
        body: String,
        using key: SymmetricKey,
    ) throws -> String {
        let payload = Payload(session: session, title: title, body: body)
        let data = try JSONEncoder().encode(payload)
        let sealed = try ChaChaPoly.seal(data, using: key)
        return sealed.combined.base64EncodedString()
    }

    private struct Payload: Encodable {
        let session: String
        let title: String
        let body: String
    }
}
