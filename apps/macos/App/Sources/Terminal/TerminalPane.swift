import AppKit
import MinoCore
import OSLog
import SwiftTerm
import SwiftUI

struct TerminalPane: NSViewRepresentable {
    let model: SessionModel
    let id: String
    let isVisible: Bool
    @Environment(\.colorScheme) private var colorScheme

    func makeCoordinator() -> TerminalConnection {
        TerminalConnection(model: model, id: id)
    }

    func makeNSView(context: Context) -> SizedTerminalView {
        let view = SizedTerminalView(frame: .zero)
        let connection = context.coordinator
        view.font = Typeface.mono(Self.fontSize)
        view.lineSpacing = Self.lineSpacing
        view.optionAsMetaKey = false
        view.terminalDelegate = connection
        view.sized = { [weak connection, weak view] in
            guard let view else { return }
            connection?.attach(to: view)
        }
        return view
    }

    func updateNSView(_ view: SizedTerminalView, context: Context) {
        context.coordinator.update(view, isVisible: isVisible, scheme: colorScheme)
    }

    static func dismantleNSView(_ view: SizedTerminalView, coordinator: TerminalConnection) {
        view.sized = nil
        coordinator.detach()
    }

    private static let fontSize: CGFloat = 13
    private static let lineSpacing: CGFloat = 1.2
}

final class SizedTerminalView: TerminalView {
    var sized: (() -> Void)?

    override func setFrameSize(_ newSize: NSSize) {
        super.setFrameSize(newSize)
        if newSize.width > 0, newSize.height > 0 {
            sized?()
        }
    }
}

final class TerminalConnection: TerminalViewDelegate {
    private let model: SessionModel
    private let id: String
    private var store: TerminalStore?
    private var task: Task<Void, Never>?
    private var isVisible = false
    private var scheme: ColorScheme?

    init(model: SessionModel, id: String) {
        self.model = model
        self.id = id
    }

    func attach(to view: TerminalView) {
        guard store == nil else { return }
        do throws(CoreError) {
            let store = try model.terminal(id)
            self.store = store
            task = Task { [weak self, weak view] in
                for await event in store.feed {
                    guard let self, let view else { return }
                    show(event, in: view)
                }
            }
        } catch {
            Logger.app.error(
                "terminal failed to attach: \(String(describing: error), privacy: .private)"
            )
        }
    }

    func update(_ view: TerminalView, isVisible: Bool, scheme: ColorScheme) {
        if scheme != self.scheme {
            self.scheme = scheme
            TerminalTheme.apply(scheme, to: view)
        }
        if isVisible, !self.isVisible {
            Task { view.window?.makeFirstResponder(view) }
        }
        self.isVisible = isVisible
    }

    func detach() {
        task?.cancel()
        store?.close()
    }

    func sizeChanged(source: TerminalView, newCols: Int, newRows: Int) {
        resize(columns: newCols, rows: newRows)
    }

    func send(source: TerminalView, data: ArraySlice<UInt8>) {
        store?.write(Data(data))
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
        case .output(let data):
            view.feed(byteArray: [UInt8](data)[...])
        case .exited:
            model.forget(terminal: id)
        case .failure(let error):
            Logger.app.error(
                "terminal input failed: \(String(describing: error), privacy: .private)"
            )
        }
    }

    private func resize(columns: Int, rows: Int) {
        guard columns > 0, rows > 0 else { return }
        store?.resize(columns: UInt16(clamping: columns), rows: UInt16(clamping: rows))
    }
}
