import MinoCore

nonisolated struct AlertsPlan: Hashable, Sendable {
    let computers: Set<ComputerID>
    let kinds: [AlertKind]
    let device: String?
}
