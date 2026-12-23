import DesignSystem
import MinoCore
import SwiftTerm
import SwiftUI
import UIKit

struct TerminalScreen: UIViewRepresentable {
    let terminal: MinoCore.Terminal
    let computer: ComputerID
    let home: HomeStore
    let keys: TerminalKeys
    let exited: () -> Void

    func makeCoordinator() -> TerminalConnection {
        TerminalConnection(keys: keys, exited: exited)
    }

    func makeUIView(context: Context) -> TerminalView {
        let font = UIFont.monospacedSystemFont(ofSize: Self.fontSize, weight: .regular)
        let view = TerminalView(frame: .zero, font: font)
        view.inputAccessoryView = nil
        view.bellStyle = .none
        view.terminalDelegate = context.coordinator
        TerminalTheme.apply(to: view)
        context.coordinator.attach(view, to: terminal, on: computer, home: home)
        return view
    }

    func updateUIView(_ view: TerminalView, context: Context) {
        view.controlModifier = keys.isControlOn
    }

    static func dismantleUIView(_ view: TerminalView, coordinator: TerminalConnection) {
        coordinator.detach()
    }

    private static let fontSize: CGFloat = 13
}
