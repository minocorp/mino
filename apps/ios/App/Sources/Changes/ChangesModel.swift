import MinoCore
import Observation

@Observable
final class ChangesModel {
    private(set) var files: [DiffFile] = []
    private(set) var isLoaded = false
    private(set) var failure: CoreError?
    private(set) var folded: Set<String> = []
    @ObservationIgnored private let source: () async throws(CoreError) -> [DiffFile]

    init(source: @escaping () async throws(CoreError) -> [DiffFile]) {
        self.source = source
    }

    func load() async {
        guard !isLoaded else { return }
        do throws(CoreError) {
            files = try await source()
        } catch {
            failure = error
        }
        isLoaded = true
    }

    func isFolded(_ file: DiffFile) -> Bool {
        folded.contains(file.path)
    }

    func toggle(_ file: DiffFile) {
        if folded.contains(file.path) {
            folded.remove(file.path)
        } else {
            folded.insert(file.path)
        }
    }
}
