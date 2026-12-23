import DesignSystem
import SwiftUI

struct SettingsList<Content: View>: View {
    @ViewBuilder let content: () -> Content

    var body: some View {
        List {
            Group(content: content)
                .listRowBackground(Color.mino.popover)
        }
        .font(.mino.body)
        .scrollContentBackground(.hidden)
        .contentMargins(.top, Space.small, for: .scrollContent)
        .background(.mino.sidebar)
    }
}

#Preview {
    SettingsList {
        Section {
            Text(verbatim: "MacBook Pro")
        }
    }
}
