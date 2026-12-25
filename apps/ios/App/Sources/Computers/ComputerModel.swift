import MinoCore
import Observation

@Observable
final class ComputerModel {
    let id: ComputerID
    private(set) var version = ""
    private(set) var settings: MachineSettings?
    var failure: CoreError?

    init(id: ComputerID) {
        self.id = id
    }

    func follow(_ home: HomeStore?) async {
        guard let home else { return }
        for await machine in home.machine(on: id).machine() {
            version = machine.daemon?.version ?? ""
            settings = machine.settings
        }
    }

    func update(_ change: SettingsChange, home: HomeStore?) async {
        guard let home else { return }
        do throws(CoreError) {
            settings = try await home.machine(on: id).update(change)
        } catch {
            failure = error
        }
    }

    func removeProject(_ project: Project, home: HomeStore?) async {
        guard let home else { return }
        do throws(CoreError) {
            try await home.removeProject(project.id, from: id)
        } catch {
            failure = error
        }
    }
}
