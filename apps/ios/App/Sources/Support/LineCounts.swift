import DesignSystem
import SwiftUI

struct LineCounts: View {
    let added: UInt32
    let removed: UInt32

    var body: some View {
        if added > 0 || removed > 0 {
            HStack(spacing: Space.extraSmall) {
                if added > 0 {
                    Text(.linesAdded(Int(added)))
                        .foregroundStyle(.mino.success)
                }
                if removed > 0 {
                    Text(.linesRemoved(Int(removed)))
                        .foregroundStyle(.mino.destructive)
                }
            }
            .font(.mino.code)
            .fixedSize()
        }
    }
}

#Preview {
    LineCounts(added: 12, removed: 3)
}
