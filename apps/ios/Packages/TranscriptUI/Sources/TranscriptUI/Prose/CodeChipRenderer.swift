import DesignSystem
import SwiftUI

struct CodeChip: TextAttribute {}

struct CodeChipRenderer: TextRenderer {
    var displayPadding: EdgeInsets {
        EdgeInsets(top: 0, leading: Self.inset, bottom: 0, trailing: Self.inset)
    }

    func draw(layout: Text.Layout, in context: inout GraphicsContext) {
        for line in layout {
            for chip in chips(in: line) {
                context.fill(
                    Path(roundedRect: chip, cornerRadius: Radius.small),
                    with: .color(.mino.stateSelected),
                )
            }
            context.draw(line)
        }
    }

    private func chips(in line: Text.Layout.Line) -> [CGRect] {
        var chips: [CGRect] = []
        var isOpen = false
        for run in line {
            guard run[CodeChip.self] != nil else {
                isOpen = false
                continue
            }
            var rect = run.typographicBounds.rect.insetBy(dx: 0, dy: -Self.lift)
            rect.origin.x -= Self.inset
            rect.size.width += Self.inset
            if isOpen, let last = chips.popLast() {
                rect = last.union(rect)
            }
            chips.append(rect)
            isOpen = true
        }
        return chips
    }

    static let inset: CGFloat = 4
    private static let lift: CGFloat = 1.5
}
