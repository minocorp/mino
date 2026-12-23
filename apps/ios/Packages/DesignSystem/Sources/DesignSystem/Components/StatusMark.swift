import SwiftUI

nonisolated public enum StatusTone: Hashable, Sendable {
    case working
    case question
    case failed
    case unread
}

public struct StatusMark: View {
    private let tone: StatusTone

    public init(tone: StatusTone) {
        self.tone = tone
    }

    public var body: some View {
        Group {
            switch tone {
            case .working:
                Spinner()
            case .question:
                Circle()
                    .fill(.mino.warning)
                    .frame(width: Self.side, height: Self.side)
                    .background {
                        Circle()
                            .fill(.mino.warning.opacity(Self.haloOpacity))
                            .padding(-Self.halo)
                    }
            case .failed:
                RoundedRectangle(cornerRadius: 1)
                    .fill(.mino.destructive)
                    .frame(width: Self.side, height: Self.side)
                    .rotationEffect(.degrees(Self.quarterTurn / 2))
            case .unread:
                Circle()
                    .fill(.mino.signal)
                    .frame(width: Self.side, height: Self.side)
            }
        }
        .frame(width: Self.frame, height: Self.frame)
    }

    private static let side: CGFloat = 7
    private static let halo: CGFloat = 3
    private static let haloOpacity = 0.22
    private static let frame: CGFloat = 14
    private static let quarterTurn = 90.0
}

public struct Spinner: View {
    @State private var isTurning = false
    @Environment(\.accessibilityReduceMotion) private var reducesMotion

    public init() {}

    public var body: some View {
        ZStack {
            Circle()
                .stroke(.mino.mutedForeground.opacity(Self.trackOpacity), lineWidth: Self.line)
            Circle()
                .trim(from: 0, to: Self.arc)
                .stroke(
                    .mino.mutedForeground,
                    style: StrokeStyle(lineWidth: Self.line, lineCap: .round),
                )
                .rotationEffect(.degrees(isTurning ? Self.fullTurn : 0))
        }
        .frame(width: Self.side, height: Self.side)
        .onAppear {
            guard !reducesMotion else { return }
            withAnimation(.linear(duration: 1).repeatForever(autoreverses: false)) {
                isTurning = true
            }
        }
    }

    private static let side: CGFloat = 11
    private static let line: CGFloat = 1.75
    private static let arc: CGFloat = 0.25
    private static let trackOpacity = 0.25
    private static let fullTurn = 360.0
}

#Preview {
    HStack {
        StatusMark(tone: .working)
        StatusMark(tone: .question)
        StatusMark(tone: .failed)
        StatusMark(tone: .unread)
    }
}
