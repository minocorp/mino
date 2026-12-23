import SwiftUI

public struct PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    public init() {}

    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.mino.calloutMedium)
            .lineLimit(1)
            .foregroundStyle(isEnabled ? .mino.primaryForeground : .mino.subtleForeground)
            .padding(.horizontal, Space.large)
            .frame(minHeight: TouchTarget.minimum)
            .background(isEnabled ? .mino.primary : .mino.stateActive, in: .capsule)
            .contentShape(.capsule)
            .opacity(configuration.isPressed ? Pressed.opacity : 1)
    }
}

public struct SecondaryButtonStyle: ButtonStyle {
    public init() {}

    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.mino.calloutMedium)
            .lineLimit(1)
            .foregroundStyle(.mino.foreground)
            .padding(.horizontal, Space.large)
            .frame(minHeight: TouchTarget.minimum)
            .background(.mino.stateSelected, in: .capsule)
            .contentShape(.capsule)
            .opacity(configuration.isPressed ? Pressed.opacity : 1)
    }
}

nonisolated private enum Pressed {
    static let opacity = 0.7
}

extension ButtonStyle where Self == PrimaryButtonStyle {
    public static var minoPrimary: PrimaryButtonStyle { PrimaryButtonStyle() }
}

extension ButtonStyle where Self == SecondaryButtonStyle {
    public static var minoSecondary: SecondaryButtonStyle { SecondaryButtonStyle() }
}

#Preview {
    HStack {
        Button {
        } label: {
            Text(verbatim: "Continue")
        }
        .buttonStyle(.minoPrimary)
        Button {
        } label: {
            Text(verbatim: "Later")
        }
        .buttonStyle(.minoSecondary)
    }
}
