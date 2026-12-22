import Foundation
import MinoCore

@Observable
final class PanelBook {
    private(set) var width: CGFloat
    var liveWidth: CGFloat?
    private var panels: [SessionRef: SessionPanel]
    @ObservationIgnored private var order: [SessionRef]

    init() {
        let stored = Preferences.value(.panels, as: StoredPanels.self)
        let remembered = stored?.sessions ?? []
        width = stored.map { CGFloat($0.width) } ?? Self.defaultWidth
        order = remembered.map(\.ref)
        panels = Dictionary(remembered.map { ($0.ref, $0.panel) }) { _, last in last }
    }

    func panel(_ ref: SessionRef) -> SessionPanel {
        panels[ref] ?? .closed
    }

    func resolvedWidth(available: CGFloat) -> CGFloat {
        let base = liveWidth ?? width
        guard available > 0 else { return base.rounded() }
        let widest = max(
            Self.minimumWidth,
            min(available * Self.maximumShare, available - Self.conversationWidth),
        )
        return min(max(base, Self.minimumWidth), widest).rounded()
    }

    func change(_ ref: SessionRef, _ change: (inout SessionPanel) -> Void) {
        let current = panel(ref)
        var next = current
        change(&next)
        guard next != current else { return }
        panels[ref] = next
        order.removeAll { $0 == ref }
        order.append(ref)
        for forgotten in order.dropLast(Self.remembered) {
            panels[forgotten] = nil
        }
        order = Array(order.suffix(Self.remembered))
        save()
    }

    func finishResize(_ width: CGFloat) {
        liveWidth = nil
        guard width != self.width else { return }
        self.width = width
        save()
    }

    private func save() {
        let sessions = order.compactMap { ref in
            panels[ref].map { StoredPanel(ref: ref, panel: $0) }
        }
        Preferences.set(StoredPanels(width: Double(width), sessions: sessions), for: .panels)
    }

    static let defaultWidth: CGFloat = 420
    private static let minimumWidth: CGFloat = 280
    private static let conversationWidth: CGFloat = 340
    private static let maximumShare: CGFloat = 0.7
    private static let remembered = 100
}

nonisolated private struct StoredPanels: Codable, Sendable {
    let width: Double
    let sessions: [StoredPanel]
}

nonisolated private struct StoredPanel: Codable, Sendable {
    let host: String
    let session: String
    let panel: SessionPanel

    init(ref: SessionRef, panel: SessionPanel) {
        host = ref.computer.rawValue
        session = ref.session.rawValue
        self.panel = panel
    }

    var ref: SessionRef {
        SessionRef(computer: ComputerID(rawValue: host), session: SessionID(rawValue: session))
    }
}
