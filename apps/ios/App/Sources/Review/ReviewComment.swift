import MinoCore

struct LineAnchor: Hashable {
    let file: String
    let side: Side
    let number: UInt32

    enum Side {
        case old
        case new
    }

    init?(file: String, line: DiffLine) {
        self.file = file
        if let number = line.newNumber {
            side = .new
            self.number = number
        } else if let number = line.oldNumber {
            side = .old
            self.number = number
        } else {
            return nil
        }
    }
}

struct ReviewComment: Identifiable {
    let anchor: LineAnchor
    let text: String

    var id: LineAnchor {
        anchor
    }

    var packetLine: String {
        "- `\(anchor.file):\(anchor.number)`: \(text)"
    }
}
