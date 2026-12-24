extension HomeStore {
    public func enableAlerts(
        _ phone: Phone,
        on computer: ComputerID,
    ) async throws(CoreError) {
        try await CoreCall.run {
            try await core.enableAlerts(host: computer.rawValue, phone: phone)
        }
    }

    public func disableAlerts(key: String, on computer: ComputerID) async throws(CoreError) {
        try await CoreCall.run {
            try await core.disableAlerts(host: computer.rawValue, key: key)
        }
    }
}
