import Foundation
import MinoCore
import Observation

@Observable
final class AddComputerModel {
    var address = ""
    var isEnteringAddress = false
    var isScanning = false
    var failure: CoreError?
    private(set) var isAdding = false

    func add(_ address: String, store: HomeStore?) async {
        guard let store else { return }
        isAdding = true
        defer { isAdding = false }
        do throws(CoreError) {
            _ = try await store.addComputer(address: address)
            self.address = ""
        } catch {
            failure = error
        }
    }
}

enum ScannedCode {
    static func address(in payload: String) -> String {
        let trimmed = payload.trimmed
        guard let url = URL(string: trimmed), url.scheme?.lowercased() == scheme else {
            return trimmed
        }
        return address(in: url) ?? trimmed
    }

    static func address(in url: URL) -> String? {
        guard url.scheme?.lowercased() == scheme else { return nil }
        let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        guard let raw = items.first(where: { $0.name == addressItem })?.value else { return nil }
        let trimmed = raw.trimmed
        return trimmed.isEmpty ? nil : trimmed
    }

    private static let scheme = "mino"
    private static let addressItem = "address"
}
