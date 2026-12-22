import DesignSystem
import SwiftUI

struct MinoButtonStyle: ButtonStyle {
    enum Variant {
        case primary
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

    func makeBody(configuration: Configuration) -> some View {
        StyledButton(
            configuration: configuration,
            variant: variant,
            size: size,
            contour: contour,
        )
    }
}

extension ButtonStyle where Self == MinoButtonStyle {
    static func mino(
        _ variant: MinoButtonStyle.Variant,
        size: MinoButtonStyle.Size = .small,
        contour: MinoButtonStyle.Contour = .rounded,
    ) -> MinoButtonStyle {
        MinoButtonStyle(variant: variant, size: size, contour: contour)
    }
}

private struct StyledButton: View {
    let configuration: ButtonStyleConfiguration
    let variant: MinoButtonStyle.Variant
    let size: MinoButtonStyle.Size
    let contour: MinoButtonStyle.Contour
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
    }

    private var isActive: Bool {
        isEnabled && (isHovered || configuration.isPressed)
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
        case .destructive:
            .mino.destructiveForeground
        case .secondary:
            .mino.secondaryForeground
        case .outline, .ghost:
            isActive ? .mino.accentForeground : .primary
        }
    }

    private var background: Color {
        switch variant {
        case .primary:
            .mino.primary.opacity(isActive ? Self.hoverOpacity : 1)
        case .destructive:
            .mino.destructive.opacity(isActive ? Self.hoverOpacity : 1)
        case .secondary:
            .mino.secondary.opacity(isActive ? Self.secondaryHover : 1)
        case .outline:
            isActive ? .mino.accent : .mino.input.opacity(Self.outlineFill)
        case .ghost:
            isActive ? .mino.accent : .clear
        }
    }

    private static let disabledOpacity = 0.5
    private static let hoverOpacity = 0.9
    private static let secondaryHover = 0.8
    private static let outlineFill = 0.3
    private static let extraSmallHeight: CGFloat = 24
    private static let compactHeight: CGFloat = 28
    private static let regularHeight: CGFloat = 36
}

struct IconButton: View {
    let symbol: String
    let label: LocalizedStringResource
    var side: CGFloat = Layout.iconButton
    var isProminent = false
    var isActive = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: side * Self.symbolRatio))
                .frame(width: side, height: side)
                .background(
                    isActive ? Color.mino.accent : .clear,
                    in: .circle,
                )
        }
        .buttonStyle(.mino(.ghost, size: .icon, contour: .circle))
        .foregroundStyle(
            isProminent || isActive ? Color.mino.foreground : Color.mino.mutedForeground
        )
        .help(Text(label))
        .accessibilityLabel(Text(label))
    }

    private static let symbolRatio = 0.5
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
