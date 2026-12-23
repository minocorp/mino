import MinoCore
import Observation

@Observable
final class ComposersModel {
    let start = StartModel()
    @ObservationIgnored private var replies: [SessionRef: ComposerModel] = [:]

    func reply(to ref: SessionRef) -> ComposerModel {
        if let known = replies[ref] {
            return known
        }
        let composer = ComposerModel(
            draftKey: "draft.\(ref.computer.rawValue).\(ref.session.rawValue)"
        )
        replies[ref] = composer
        return composer
    }
}
