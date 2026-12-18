import OSLog

extension Logger {
    nonisolated static let app = Logger(subsystem: "ai.minocorp.mino", category: "app")
}
