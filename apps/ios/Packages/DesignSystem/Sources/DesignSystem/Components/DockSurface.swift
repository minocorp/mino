import SwiftUI

public struct DockSurface<Content: View>: View {
    private let content: Content

    public init(@ViewBuilder content: () -> Content) {
        self.content = content()
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            content
        }
        .background(.mino.raised, in: shape)
        .clipShape(shape)
        .overlay {
            shape.strokeBorder(.mino.input)
        }
        .shadow(
            color: .mino.shadow.opacity(Self.shadowOpacity),
            radius: Space.medium,
            y: Space.extraSmall,
        )
        .padding(.horizontal, Space.medium)
        .padding(.bottom, Space.small)
    }

    private var shape: RoundedRectangle {
        RoundedRectangle(cornerRadius: Radius.dock)
    }

    private static var shadowOpacity: Double { 0.4 }
}

public struct Hairline: View {
    public init() {}

    public var body: some View {
        Rectangle()
            .fill(.mino.border)
            .frame(height: 1)
    }
}

#Preview {
    DockSurface {
        Text(verbatim: "Reply")
            .padding(Space.large)
        Hairline()
        Text(verbatim: "Send")
            .padding(Space.large)
    }
}
