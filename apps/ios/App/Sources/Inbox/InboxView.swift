import DesignSystem
import SwiftUI

struct InboxView: View {
    var body: some View {
        ContentUnavailableView {
            Label(.inboxEmptyTitle, systemImage: "tray")
        } description: {
            Text(.inboxEmptyDescription)
                .foregroundStyle(.mino.mutedForeground)
        }
        .navigationTitle(Text(.inboxTitle))
    }
}

#Preview {
    NavigationStack {
        InboxView()
    }
}
