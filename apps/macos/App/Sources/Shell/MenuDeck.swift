import DesignSystem
import SwiftUI

enum MenuPlacement {
    case belowLeading
    case belowTrailing
    case aboveLeading
    case aboveTrailing
}

@Observable
final class MenuDeck {
    struct Presentation {
        let id: String
        let anchor: CGRect
        let placement: MenuPlacement
        let hasSurface: Bool
        let content: AnyView
    }

    private(set) var active: Presentation?
    var windowSize: CGSize = .zero

    nonisolated static let space = "mino-window"

    func isOpen(_ id: String) -> Bool {
        active?.id == id
    }

    func open<Content: View>(
        id: String,
        anchor: CGRect,
        placement: MenuPlacement = .belowLeading,
        hasSurface: Bool = true,
        @ViewBuilder content: () -> Content,
    ) {
        active = Presentation(
            id: id,
            anchor: anchor,
            placement: placement,
            hasSurface: hasSurface,
            content: AnyView(content()),
        )
    }

    func toggle<Content: View>(
        id: String,
        anchor: CGRect,
        placement: MenuPlacement = .belowLeading,
        hasSurface: Bool = true,
        @ViewBuilder content: () -> Content,
    ) {
        if isOpen(id) {
            close()
        } else {
            open(
                id: id,
                anchor: anchor,
                placement: placement,
                hasSurface: hasSurface,
                content: content,
            )
        }
    }

    func close() {
        active = nil
    }
}

struct MenuOverlay: View {
    @Environment(AppModel.self) private var app
    @State private var menuSize: CGSize = .zero

    var body: some View {
        ZStack(alignment: .topLeading) {
            if let active = app.menus.active {
                let point = origin(for: active)
                Color.clear
                    .contentShape(.rect)
                    .onTapGesture { app.menus.close() }
                Button(.cancel) {
                    app.menus.close()
                }
                .keyboardShortcut(.cancelAction)
                .frame(width: 0, height: 0)
                .opacity(0)
                Group {
                    if active.hasSurface {
                        MenuSurface {
                            active.content
                        }
                    } else {
                        active.content
                    }
                }
                .onGeometryChange(for: CGSize.self) {
                    $0.size
                } action: {
                    menuSize = $0
                }
                .offset(x: point.x, y: point.y)
                .opacity(menuSize == .zero ? 0 : 1)
                .transition(.opacity)
                .id(active.id)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .animation(.snappy(duration: Self.animation), value: app.menus.active?.id)
        .onChange(of: app.menus.active?.id) {
            menuSize = .zero
        }
    }

    private func origin(for presentation: MenuDeck.Presentation) -> CGPoint {
        let window = app.menus.windowSize
        let anchor = presentation.anchor
        let size = menuSize
        let rawX: CGFloat =
            switch presentation.placement {
            case .belowLeading, .aboveLeading:
                anchor.minX
            case .belowTrailing, .aboveTrailing:
                anchor.maxX - size.width
            }
        let maxX = max(Self.margin, window.width - size.width - Self.margin)
        let x = min(max(rawX, Self.margin), maxX)
        let belowY = anchor.maxY + Self.gap
        let aboveY = anchor.minY - Self.gap - size.height
        let fitsBelow = belowY + size.height <= window.height - Self.margin
        let fitsAbove = aboveY >= Self.margin
        let preferredY: CGFloat =
            switch presentation.placement {
            case .belowLeading, .belowTrailing:
                fitsBelow || !fitsAbove ? belowY : aboveY
            case .aboveLeading, .aboveTrailing:
                fitsAbove || !fitsBelow ? aboveY : belowY
            }
        let maxY = max(Self.margin, window.height - size.height - Self.margin)
        let y = min(max(preferredY, Self.margin), maxY)
        return CGPoint(x: x.rounded(), y: y.rounded())
    }

    private static let margin: CGFloat = 8
    private static let gap: CGFloat = 6
    private static let animation = 0.12
}

struct MenuSurface<Content: View>: View {
    @ViewBuilder let content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            content()
        }
        .padding(Self.padding)
        .background(.mino.popover, in: .rect(cornerRadius: Layout.insetCorner))
        .overlay {
            RoundedRectangle(cornerRadius: Layout.insetCorner)
                .strokeBorder(.mino.border)
        }
        .shadow(
            color: .black.opacity(Self.shadowOpacity),
            radius: Self.shadowRadius,
            y: Self.shadowDrop,
        )
    }

    private static var padding: CGFloat { 5 }
    private static var shadowOpacity: Double { 0.28 }
    private static var shadowRadius: CGFloat { 14 }
    private static var shadowDrop: CGFloat { 6 }
}

struct MenuSectionHeader: View {
    let title: LocalizedStringResource

    var body: some View {
        Text(title)
            .font(.mino.caption.weight(.medium))
            .foregroundStyle(.mino.mutedForeground)
            .padding(.horizontal, Space.small + 1)
            .padding(.top, Space.extraSmall + 1)
            .padding(.bottom, 2)
    }
}

struct MenuDivider: View {
    var body: some View {
        Rectangle()
            .fill(.mino.border)
            .frame(height: 1)
            .padding(.vertical, Space.extraSmall)
    }
}

struct MenuItemButton<Icon: View>: View {
    let title: String
    var note: String?
    var isChecked = false
    var isDestructive = false
    let action: () -> Void
    @ViewBuilder let icon: () -> Icon
    @Environment(AppModel.self) private var app
    @Environment(\.isEnabled) private var isEnabled

    var body: some View {
        Button {
            app.menus.close()
            action()
        } label: {
            HStack(spacing: Space.small) {
                icon()
                Text(verbatim: title)
                    .lineLimit(1)
                if let note, !note.isEmpty {
                    Text(verbatim: note)
                        .font(.mino.caption)
                        .foregroundStyle(.mino.mutedForeground)
                        .lineLimit(1)
                }
                Spacer(minLength: Space.medium)
                if isChecked {
                    Image(systemName: "checkmark")
                        .font(.system(size: Self.checkSize, weight: .medium))
                }
            }
            .foregroundStyle(isDestructive ? Color.mino.destructive : .mino.foreground)
            .padding(.horizontal, Space.small + 1)
            .frame(maxWidth: .infinity, minHeight: Self.height, alignment: .leading)
        }
        .buttonStyle(.surface(cornerRadius: Radius.medium, fill: .mino.accent))
        .opacity(isEnabled ? 1 : Self.disabledOpacity)
    }

    private static var height: CGFloat { 29 }
    private static var checkSize: CGFloat { 11 }
    private static var disabledOpacity: Double { 0.4 }
}

extension MenuItemButton where Icon == EmptyView {
    init(
        _ label: LocalizedStringResource,
        note: String? = nil,
        isChecked: Bool = false,
        isDestructive: Bool = false,
        action: @escaping () -> Void,
    ) {
        self.init(
            title: String(localized: label),
            note: note,
            isChecked: isChecked,
            isDestructive: isDestructive,
            action: action,
        ) {
            EmptyView()
        }
    }

    init(
        verbatim title: String,
        note: String? = nil,
        isChecked: Bool = false,
        isDestructive: Bool = false,
        action: @escaping () -> Void,
    ) {
        self.init(
            title: title,
            note: note,
            isChecked: isChecked,
            isDestructive: isDestructive,
            action: action,
        ) {
            EmptyView()
        }
    }
}

struct MenuTrigger<Label: View, Content: View>: View {
    let id: String
    var placement: MenuPlacement = .belowLeading
    var contour: MinoButtonStyle.Contour = .circle
    var hasSurface = true
    var help: LocalizedStringResource?
    @ViewBuilder let label: (Bool) -> Label
    @ViewBuilder let content: () -> Content
    @Environment(AppModel.self) private var app
    @State private var anchor: CGRect = .zero

    var body: some View {
        let isOpen = app.menus.isOpen(id)
        Button {
            app.menus.toggle(
                id: id,
                anchor: anchor,
                placement: placement,
                hasSurface: hasSurface,
                content: content,
            )
        } label: {
            label(isOpen)
        }
        .buttonStyle(.mino(.ghost, size: .icon, contour: contour, isActive: isOpen))
        .onGeometryChange(for: CGRect.self) {
            $0.frame(in: .named(MenuDeck.space))
        } action: {
            anchor = $0
        }
        .modifier(OptionalHelp(label: help))
    }
}

private struct OptionalHelp: ViewModifier {
    let label: LocalizedStringResource?

    func body(content: Content) -> some View {
        if let label {
            content
                .help(Text(label))
                .accessibilityLabel(Text(label))
        } else {
            content
        }
    }
}
