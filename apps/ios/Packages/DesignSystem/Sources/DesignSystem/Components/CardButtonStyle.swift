import SwiftUI

public struct CardButtonStyle: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reducesMotion

    public init() {}

    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed && !reducesMotion ? Self.pressedScale : 1)
            .opacity(configuration.isPressed ? Self.pressedOpacity : 1)
            .animation(.snappy(duration: Self.duration), value: configuration.isPressed)
    }

    private static let pressedScale = 0.98
    private static let pressedOpacity = 0.85
    private static let duration = 0.18
}

extension ButtonStyle where Self == CardButtonStyle {
    public static var minoCard: CardButtonStyle { CardButtonStyle() }
}

#Preview {
    Button {
    } label: {
        Text(verbatim: "Card")
            .padding(Space.large)
            .background(.mino.card, in: .rect(cornerRadius: Radius.extraLarge))
    }
    .buttonStyle(.minoCard)
}
