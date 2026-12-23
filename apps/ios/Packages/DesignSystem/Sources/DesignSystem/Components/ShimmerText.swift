import SwiftUI

public struct ShimmerText: View {
    private let text: Text
    @Environment(\.accessibilityReduceMotion) private var reducesMotion

    public init(_ text: Text) {
        self.text = text
    }

    public var body: some View {
        if reducesMotion {
            text.foregroundStyle(.mino.mutedForeground)
        } else {
            TimelineView(.animation) { context in
                text.foregroundStyle(gradient(at: context.date))
            }
        }
    }

    private func gradient(at date: Date) -> LinearGradient {
        let progress =
            date.timeIntervalSinceReferenceDate
            .truncatingRemainder(dividingBy: Self.duration) / Self.duration
        let center = progress * Self.travel - Self.lead
        return LinearGradient(
            stops: [
                .init(color: .mino.mutedForeground, location: center - Self.halfWidth),
                .init(color: .mino.foreground, location: center),
                .init(color: .mino.mutedForeground, location: center + Self.halfWidth),
            ],
            startPoint: .leading,
            endPoint: .trailing,
        )
    }

    private static let duration = 2.2
    private static let travel = 1.6
    private static let lead = 0.3
    private static let halfWidth = 0.2
}

#Preview {
    ShimmerText(Text(verbatim: "Reading link.rs"))
}
