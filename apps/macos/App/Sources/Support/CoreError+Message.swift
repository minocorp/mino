import Foundation
import MinoCore

extension CoreError {
    var message: String {
        switch self {
        case .Offline:
            String(localized: .errorOffline)
        case .NotOwner:
            String(localized: .errorNotOwner)
        case .Outdated:
            String(localized: .errorOutdated)
        case .Unsupported:
            String(localized: .errorUnsupported)
        case .TimedOut:
            String(localized: .errorTimedOut)
        case .UnknownComputer:
            String(localized: .errorUnknownComputer)
        case .InvalidAddress:
            String(localized: .errorInvalidAddress)
        case .CannotStart:
            String(localized: .errorCannotStart)
        case .Rejected(let message):
            message
        }
    }
}

struct FailureAlert: LocalizedError {
    let failure: CoreError

    var errorDescription: String? {
        failure.message
    }
}
