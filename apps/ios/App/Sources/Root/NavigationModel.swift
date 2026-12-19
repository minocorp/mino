import MinoCore
import SwiftUI

@Observable
final class NavigationModel {
    var path = NavigationPath()

    func open(_ ref: SessionRef) {
        path.append(ref)
    }
}

struct ComputersRoute: Hashable {}

struct ChangesRoute: Hashable {
    let turn: UInt64
}
