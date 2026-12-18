import DesignSystem
import SwiftUI

struct ColorsView: View {
    var body: some View {
        List(MinoColorToken.allCases, id: \.self) { token in
            ColorRow(token: token)
        }
        .navigationTitle(Text(verbatim: "Colors"))
    }
}

private struct ColorRow: View {
    let token: MinoColorToken

    var body: some View {
        HStack(spacing: Space.medium) {
            Swatch(color: token.color)
                .environment(\.colorScheme, .light)
            Swatch(color: token.color)
                .environment(\.colorScheme, .dark)
            Text(verbatim: token.rawValue)
                .font(.mino.code)
        }
    }
}

private struct Swatch: View {
    let color: Color

    var body: some View {
        RoundedRectangle(cornerRadius: Radius.medium)
            .fill(color)
            .frame(width: TouchTarget.minimum, height: TouchTarget.minimum)
            .overlay {
                RoundedRectangle(cornerRadius: Radius.medium)
                    .strokeBorder(.mino.border)
            }
    }
}

#Preview {
    NavigationStack {
        ColorsView()
    }
}
