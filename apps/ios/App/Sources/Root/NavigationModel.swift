import MinoCore
import SwiftUI

enum Route: Hashable {
    case session(SessionRef)
    case subagent(SubagentID, name: String)
    case review(ReviewScope)
    case terminal
    case search
    case computers
    case computer(ComputerID)
}

enum ReviewScope: Hashable {
    case turn(UInt64)
    case uncommitted
}

@Observable
final class NavigationModel {
    var path: [Route] = [] {
        didSet {
            closeLeftSession()
        }
    }
    private(set) var session: SessionModel?

    func open(_ ref: SessionRef) {
        guard session?.ref != ref else { return }
        let model = SessionModel(ref: ref)
        path = path.prefix { $0 == .search } + [.session(ref)]
        session = model
    }

    func close(_ ref: SessionRef) {
        guard session?.ref == ref, let index = path.firstIndex(of: .session(ref)) else { return }
        path.removeSubrange(index...)
    }

    private func closeLeftSession() {
        guard let ref = session?.ref, !path.contains(.session(ref)) else { return }
        session = nil
    }
}
