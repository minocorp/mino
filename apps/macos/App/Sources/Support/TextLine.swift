import AppKit
import DesignSystem
import SwiftUI

struct TextLine: ViewModifier {
    let height: CGFloat
    let size: CGFloat

    func body(content: Content) -> some View {
        let extra = max(0, height - Typeface.lineHeight(size))
        content
            .lineSpacing(extra)
            .padding(.vertical, extra / 2)
    }
}

extension View {
    func textLine(
        _ height: CGFloat = TypeScale.bodyLine,
        size: CGFloat = TypeScale.body,
    ) -> some View {
        modifier(TextLine(height: height, size: size))
    }
}
