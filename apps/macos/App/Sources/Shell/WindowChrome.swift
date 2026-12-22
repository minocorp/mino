import AppKit
import DesignSystem
import SwiftUI

struct WindowChrome: NSViewRepresentable {
    let app: AppModel

    func makeNSView(context: Context) -> ChromeView {
        ChromeView { window in
            app.window = window
        }
    }

    func updateNSView(_ view: ChromeView, context: Context) {
        view.placeLights()
    }
}

final class ChromeView: NSView {
    private let onWindow: (NSWindow) -> Void

    init(onWindow: @escaping (NSWindow) -> Void) {
        self.onWindow = onWindow
        super.init(frame: .zero)
    }

    required init?(coder: NSCoder) {
        nil
    }

    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        guard let window else { return }
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.styleMask.insert(.fullSizeContentView)
        window.isMovableByWindowBackground = false
        window.backgroundColor = MinoColorToken.sidebar.nsColor
        window.tabbingMode = .disallowed
        onWindow(window)
        placeLights()
    }

    override func setFrameSize(_ newSize: NSSize) {
        super.setFrameSize(newSize)
        placeLights()
    }

    override func layout() {
        super.layout()
        placeLights()
    }

    override func viewDidEndLiveResize() {
        super.viewDidEndLiveResize()
        placeLights()
    }

    func placeLights() {
        guard let window, !window.styleMask.contains(.fullScreen),
            let close = window.standardWindowButton(.closeButton),
            let minimize = window.standardWindowButton(.miniaturizeButton),
            let zoom = window.standardWindowButton(.zoomButton),
            let container = close.superview?.superview
        else { return }
        let height = Layout.topBarHeight
        var frame = container.frame
        if frame.height != height || frame.maxY != window.frame.height {
            frame.size.height = height
            frame.origin.y = window.frame.height - height
            container.frame = frame
        }
        let spacing = minimize.frame.minX - close.frame.minX
        let superviewHeight = close.superview?.bounds.height ?? height
        for (index, button) in [close, minimize, zoom].enumerated() {
            let y = ((superviewHeight - button.frame.height) / 2).rounded()
            let origin = NSPoint(
                x: Layout.lightsLeft + CGFloat(index) * spacing,
                y: y,
            )
            if button.frame.origin != origin {
                button.setFrameOrigin(origin)
            }
        }
    }
}
