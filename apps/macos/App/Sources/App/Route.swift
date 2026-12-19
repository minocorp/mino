import MinoCore

enum Route: Hashable {
    case newSession
    case session(SessionRef)
    case settings

    init(stored: StoredRoute?) {
        guard let stored else {
            self = .newSession
            return
        }
        switch stored.kind {
        case .newSession:
            self = .newSession
        case .settings:
            self = .settings
        case .session:
            guard let host = stored.host, let session = stored.session else {
                self = .newSession
                return
            }
            self = .session(
                SessionRef(
                    computer: ComputerID(rawValue: host),
                    session: SessionID(rawValue: session),
                )
            )
        }
    }

    var stored: StoredRoute {
        switch self {
        case .newSession:
            StoredRoute(kind: .newSession, host: nil, session: nil)
        case .settings:
            StoredRoute(kind: .settings, host: nil, session: nil)
        case .session(let ref):
            StoredRoute(
                kind: .session,
                host: ref.computer.rawValue,
                session: ref.session.rawValue,
            )
        }
    }

    var isNewSession: Bool {
        self == .newSession
    }

    var session: SessionRef? {
        guard case .session(let ref) = self else { return nil }
        return ref
    }
}
