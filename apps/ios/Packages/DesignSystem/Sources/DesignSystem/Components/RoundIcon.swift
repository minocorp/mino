import SwiftUI

public struct RoundIcon: View {
    private let symbol: String
    private let isFilled: Bool
    @Environment(\.isEnabled) private var isEnabled

    public init(symbol: String, isFilled: Bool = false) {
        self.symbol = symbol
        self.isFilled = isFilled
    }

    public var body: some View {
        Image(systemName: symbol)
            .font(.system(.body, weight: .semibold))
            .foregroundStyle(foreground)
            .contentTransition(.symbolEffect(.replace))
            .frame(width: Self.side, height: Self.side)
            .background(background, in: .circle)
            .frame(width: TouchTarget.minimum, height: TouchTarget.minimum)
            .contentShape(.rect)
            .dynamicTypeSize(...DynamicTypeSize.xLarge)
    }

    private var foreground: Color {
        guard isFilled else { return isEnabled ? .mino.foreground : .mino.subtleForeground }
        return isEnabled ? .mino.primaryForeground : .mino.subtleForeground
    }

    private var background: Color {
        guard isFilled else { return .clear }
        return isEnabled ? .mino.primary : .mino.stateActive
    }

    private static let side: CGFloat = 34
}

#Preview {
    HStack {
        RoundIcon(symbol: "plus")
        RoundIcon(symbol: "arrow.up", isFilled: true)
    }
}
