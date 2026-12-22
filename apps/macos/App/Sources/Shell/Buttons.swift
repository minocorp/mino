import DesignSystem
import SwiftUI

struct FlatButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
    }
}

extension ButtonStyle where Self == FlatButtonStyle {
    static var flat: FlatButtonStyle {
        FlatButtonStyle()
    }
}

struct SurfaceButtonStyle: ButtonStyle {
    var isSelected = false
    var cornerRadius: CGFloat = Radius.medium
    var fill: Color = .mino.accent

    func makeBody(configuration: Configuration) -> some View {
        SurfaceButtonBody(
            configuration: configuration,
            isSelected: isSelected,
            cornerRadius: cornerRadius,
            fill: fill,
        )
    }
}

extension ButtonStyle where Self == SurfaceButtonStyle {
    static func surface(
        isSelected: Bool = false,
        cornerRadius: CGFloat = Radius.medium,
        fill: Color = .mino.accent,
    ) -> SurfaceButtonStyle {
        SurfaceButtonStyle(isSelected: isSelected, cornerRadius: cornerRadius, fill: fill)
    }
}

private struct SurfaceButtonBody: View {
    let configuration: ButtonStyleConfiguration
    let isSelected: Bool
    let cornerRadius: CGFloat
    let fill: Color
    @Environment(\.isEnabled) private var isEnabled
    @State private var isHovered = false

    var body: some View {
        configuration.label
            .background(background, in: .rect(cornerRadius: cornerRadius))
            .contentShape(.rect(cornerRadius: cornerRadius))
            .onHover { isHovered = $0 }
            .animation(.easeOut(duration: Self.hoverAnimation), value: isHovered)
            .animation(.easeOut(duration: Self.pressAnimation), value: configuration.isPressed)
    }

    private var background: Color {
        guard isEnabled else {
            return isSelected ? fill : .clear
        }
        if configuration.isPressed || isSelected {
            return fill
        }
        return isHovered ? fill.opacity(Self.hoverOpacity) : .clear
    }

    private static let hoverOpacity = 0.6
    private static let hoverAnimation = 0.1
    private static let pressAnimation = 0.08
}

struct MinoButtonStyle: ButtonStyle {
    enum Variant {
        case primary
        case inverted
        case secondary
        case outline
        case ghost
        case destructive
    }

    enum Size {
        case extraSmall
        case compact
        case small
        case regular
        case icon
    }

    enum Contour {
        case rounded
        case circle
        case capsule
    }

    let variant: Variant
    let size: Size
    let contour: Contour
    var isActive = false

    func makeBody(configuration: Configuration) -> some View {
        StyledButton(
            configuration: configuration,
            variant: variant,
            size: size,
            contour: contour,
            isForcedActive: isActive,
        )
    }
}

extension ButtonStyle where Self == MinoButtonStyle {
    static func mino(
        _ variant: MinoButtonStyle.Variant,
        size: MinoButtonStyle.Size = .small,
        contour: MinoButtonStyle.Contour = .rounded,
        isActive: Bool = false,
    ) -> MinoButtonStyle {
        MinoButtonStyle(variant: variant, size: size, contour: contour, isActive: isActive)
    }
}

private struct StyledButton: View {
    let configuration: ButtonStyleConfiguration
    let variant: MinoButtonStyle.Variant
    let size: MinoButtonStyle.Size
    let contour: MinoButtonStyle.Contour
    let isForcedActive: Bool
    @Environment(\.isEnabled) private var isEnabled
    @State private var isHovered = false

    var body: some View {
        configuration.label
            .font(size == .extraSmall ? .mino.caption.weight(.medium) : .mino.body.weight(.medium))
            .lineLimit(1)
            .padding(.horizontal, padding)
            .frame(minHeight: height)
            .foregroundStyle(foreground)
            .background(background, in: shape)
            .overlay {
                if variant == .outline {
                    RoundedRectangle(cornerRadius: Radius.medium)
                        .strokeBorder(.mino.input)
                }
            }
            .opacity(isEnabled ? 1 : Self.disabledOpacity)
            .contentShape(shape)
            .onHover { isHovered = $0 }
            .animation(.easeOut(duration: Self.hoverAnimation), value: isHovered)
            .animation(.easeOut(duration: Self.pressAnimation), value: configuration.isPressed)
    }

    private var isPressed: Bool {
        isEnabled && (configuration.isPressed || isForcedActive)
    }

    private var isActive: Bool {
        isEnabled && (isHovered || configuration.isPressed || isForcedActive)
    }

    private var shape: AnyShape {
        switch contour {
        case .rounded:
            AnyShape(.rect(cornerRadius: Radius.medium))
        case .circle:
            AnyShape(.circle)
        case .capsule:
            AnyShape(.capsule)
        }
    }

    private var padding: CGFloat {
        switch size {
        case .extraSmall:
            Space.small
        case .compact, .small:
            Space.medium
        case .regular:
            Space.large
        case .icon:
            0
        }
    }

    private var height: CGFloat {
        switch size {
        case .extraSmall:
            Self.extraSmallHeight
        case .compact:
            Self.compactHeight
        case .small:
            Layout.controlHeight
        case .regular:
            Self.regularHeight
        case .icon:
            0
        }
    }

    private var foreground: Color {
        switch variant {
        case .primary:
            .mino.primaryForeground
        case .inverted:
            .mino.background
        case .destructive:
            .mino.destructiveForeground
        case .secondary:
            .mino.secondaryForeground
        case .outline:
            isActive ? .mino.foreground : .primary
        case .ghost:
            if size == .icon {
                isActive ? .mino.foreground : .mino.mutedForeground
            } else {
                isActive ? .mino.foreground : .primary
            }
        }
    }

    private var background: Color {
        switch variant {
        case .primary:
            .mino.primary.opacity(isPressed ? Self.pressOpacity : isActive ? Self.hoverOpacity : 1)
        case .inverted:
            .mino.foreground.opacity(
                isPressed ? Self.pressOpacity : isActive ? Self.hoverOpacity : 1
            )
        case .destructive:
            .mino.destructive.opacity(
                isPressed ? Self.pressOpacity : isActive ? Self.hoverOpacity : 1
            )
        case .secondary:
            .mino.secondary.opacity(isActive ? Self.secondaryHover : 1)
        case .outline:
            isPressed ? .mino.accent : isActive ? .mino.accent.opacity(Self.ghostHover) : .clear
        case .ghost:
            isPressed ? .mino.accent : isActive ? .mino.accent.opacity(Self.ghostHover) : .clear
        }
    }

    private static let disabledOpacity = 0.35
    private static let hoverOpacity = 0.9
    private static let pressOpacity = 0.8
    private static let secondaryHover = 0.8
    private static let ghostHover = 0.65
    private static let hoverAnimation = 0.1
    private static let pressAnimation = 0.08
    private static let extraSmallHeight: CGFloat = 24
    private static let compactHeight: CGFloat = 28
    private static let regularHeight: CGFloat = 36
}

struct IconButton: View {
    let symbol: String
    let label: LocalizedStringResource
    var side: CGFloat = Layout.iconButton
    var isActive = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: side * Self.symbolRatio, weight: .regular))
                .frame(width: side, height: side)
        }
        .buttonStyle(.mino(.ghost, size: .icon, contour: .circle, isActive: isActive))
        .help(Text(label))
        .accessibilityLabel(Text(label))
    }

    private static let symbolRatio = 0.46
}

struct Kbd: View {
    let keys: String

    var body: some View {
        Text(verbatim: keys)
            .font(.mino.caption.weight(.medium))
            .foregroundStyle(.mino.mutedForeground)
            .padding(.horizontal, Space.extraSmall)
            .frame(minWidth: Self.side, minHeight: Self.side)
            .background(.mino.muted, in: .rect(cornerRadius: Radius.small))
    }

    private static let side: CGFloat = 20
}

struct Spinner: View {
    var side: CGFloat = 14

    var body: some View {
        ProgressView()
            .progressViewStyle(.circular)
            .controlSize(.small)
            .scaleEffect(side / Self.nativeSide)
            .frame(width: side, height: side)
    }

    private static let nativeSide: CGFloat = 16
}

struct BreathingDot: View {
    var side: CGFloat = Self.defaultSide
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var isDimmed = false

    var body: some View {
        Circle()
            .fill(.mino.mutedForeground)
            .frame(width: side, height: side)
            .opacity(isDimmed ? Self.dimOpacity : 1)
            .onAppear {
                guard !reduceMotion else { return }
                withAnimation(.easeInOut(duration: Self.cycle).repeatForever(autoreverses: true)) {
                    isDimmed = true
                }
            }
    }

    private static let defaultSide: CGFloat = 6
    private static let dimOpacity = 0.3
    private static let cycle = 1.15
}
