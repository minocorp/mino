import MinoCore
import OSLog
import SwiftTerm
import SwiftUI

final class TerminalConnection: TerminalViewDelegate {
    private let keys: TerminalKeys
    private let exited: () -> Void
    private var store: TerminalStore?
    private var task: Task<Void, Never>?

    init(keys: TerminalKeys, exited: @escaping () -> Void) {
        self.keys = keys
        self.exited = exited
    }

    func attach(
        _ view: TerminalView,
        to terminal: MinoCore.Terminal,
        on computer: ComputerID,
        home: HomeStore,
    ) {
        do throws(CoreError) {
            let store = try home.terminal(terminal.terminalID, on: computer)
            self.store = store
            keys.press = { [weak view] key in
                view?.press(key)
            }
            task = Task { [weak self, weak view] in
                for await event in store.feed {
                    guard let self, let view else { return }
                    show(event, in: view)
                }
            }
        } catch {
            log(error)
        }
    }

    func detach() {
        keys.press = nil
        keys.isControlOn = false
        task?.cancel()
        store?.close()
    }

    func sizeChanged(source: TerminalView, newCols: Int, newRows: Int) {
        resize(columns: newCols, rows: newRows)
    }

    func send(source: TerminalView, data: ArraySlice<UInt8>) {
        store?.write(Data(data))
        keys.isControlOn = false
    }

    func setTerminalTitle(source: TerminalView, title: String) {}

    func hostCurrentDirectoryUpdate(source: TerminalView, directory: String?) {}

    func scrolled(source: TerminalView, position: Double) {}

    func rangeChanged(source: TerminalView, startY: Int, endY: Int) {}

    private func show(_ event: TerminalFeed, in view: TerminalView) {
        switch event {
        case .snapshot(let data):
            view.resetToInitialState()
            view.feed(byteArray: [UInt8](data)[...])
            let size = view.terminalDimensions
            resize(columns: size.cols, rows: size.rows)
            _ = view.becomeFirstResponder()
        case .output(let data):
            view.feed(byteArray: [UInt8](data)[...])
        case .exited:
            exited()
        case .failure(let error):
            log(error)
        }
    }

    private func resize(columns: Int, rows: Int) {
        guard columns > 0, rows > 0 else { return }
        store?.resize(columns: UInt16(clamping: columns), rows: UInt16(clamping: rows))
    }

    private func log(_ error: CoreError) {
        Logger.app.error("terminal failed: \(String(describing: error), privacy: .private)")
    }
}

extension TerminalView {
    func press(_ key: TerminalKey) {
        switch key {
        case .escape:
            send([Self.escapeByte])
        case .tab:
            send([Self.tabByte])
        case .control:
            break
        case .up:
            sendKeyUp()
        case .down:
            sendKeyDown()
        case .left:
            sendKeyLeft()
        case .right:
            sendKeyRight()
        }
    }

    private static let escapeByte: UInt8 = 0x1B
    private static let tabByte: UInt8 = 0x09
}
