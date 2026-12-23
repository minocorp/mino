import DesignSystem
import SwiftUI

extension View {
    func prominentAction() -> some View {
        buttonStyle(.glassProminent)
            .tint(.mino.signalFill)
    }
}
