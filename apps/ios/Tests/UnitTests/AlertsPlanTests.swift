import MinoCore
import Testing

@testable import Mino

struct AlertsPlanTests {
    @Test func `plan includes only connected computers`() {
        let model = AlertsModel()
        let computers = [
            makeComputer(id: "connected-mac", state: .connected),
            makeComputer(id: "offline-mac", state: .offline),
            makeComputer(id: "connecting-mac", state: .connecting),
            makeComputer(id: "untrusted-mac", state: .notOwner),
            makeComputer(id: "outdated-mac", state: .outdated),
        ]

        let plan = model.plan(for: computers)

        #expect(plan.computers == [ComputerID(rawValue: "connected-mac")])
    }

    @Test func `plans with identical computers, kinds, and device are equal`() {
        let first = AlertsPlan(
            computers: [ComputerID(rawValue: "mac")],
            kinds: [.needed, .finished],
            device: "abc123",
        )
        let second = AlertsPlan(
            computers: [ComputerID(rawValue: "mac")],
            kinds: [.needed, .finished],
            device: "abc123",
        )
        let different = AlertsPlan(
            computers: [ComputerID(rawValue: "mac")],
            kinds: [.needed],
            device: "abc123",
        )

        #expect(first == second)
        #expect(first != different)
    }

    private func makeComputer(id: String, state: LinkState) -> Computer {
        Computer(
            id: id,
            name: id,
            os: "macos",
            isLocal: false,
            state: state,
            seenAtMs: 0,
            working: 0,
            projects: [],
            agents: [],
            limits: [],
        )
    }
}
