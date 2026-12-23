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
        case .UnknownName:
            String(localized: .errorUnknownName)
        case .CannotStart:
            String(localized: .errorCannotStart)
        case .Rejected(let message):
            message
        }
    }

    var unsentMessage: String {
        switch self {
        case .Offline, .TimedOut:
            String(localized: .messageUnsent)
        case .NotOwner, .Outdated, .Unsupported, .UnknownComputer, .InvalidAddress, .UnknownName,
            .CannotStart, .Rejected:
            message
        }
    }
}
