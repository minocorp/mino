import CryptoKit
import Foundation

public struct OpenedAlert: Equatable, Sendable {
    public let address: AlertAddress
    public let title: String
    public let body: String

    public init?(message: String, keys: [String: SymmetricKey]) {
        guard let data = Data(base64Encoded: message),
            let sealed = try? ChaChaPoly.SealedBox(combined: data)
        else { return nil }
        for (computer, key) in keys {
            guard let text = try? ChaChaPoly.open(sealed, using: key),
                let content = try? JSONDecoder().decode(Content.self, from: text)
            else { continue }
            address = AlertAddress(computer: computer, session: content.session)
            title = content.title
            body = content.body
            return
        }
        return nil
    }

    private struct Content: Decodable {
        let session: String
        let title: String
        let body: String
    }
}
