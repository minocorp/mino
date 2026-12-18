enum CoreCall {
    static func make<T>(_ work: () throws -> T) throws(CoreError) -> T {
        do {
            return try work()
        } catch let error as CoreError {
            throw error
        } catch {
            throw .Rejected(message: error.localizedDescription)
        }
    }

    static func run<T>(_ work: () async throws -> T) async throws(CoreError) -> T {
        do {
            return try await work()
        } catch let error as CoreError {
            throw error
        } catch {
            throw .Rejected(message: error.localizedDescription)
        }
    }
}
