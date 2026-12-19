import MinoCore

struct ChangesVersion: Hashable {
    let turns: Int
    let last: UInt64?
    let ending: Ending?
    let changes: [FileChange]
}

extension SessionModel {
    var changesVersion: ChangesVersion {
        let last = turns.last?.outline
        return ChangesVersion(
            turns: turns.count,
            last: last?.id,
            ending: last?.ending,
            changes: last?.changes ?? [],
        )
    }
}
