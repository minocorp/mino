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
        guard let url = URL(string: trimmed), url.scheme == scheme else { return trimmed }
        let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        return items.first { $0.name == addressItem }?.value ?? trimmed
    }

    private static let scheme = "mino"
    private static let addressItem = "address"
}
