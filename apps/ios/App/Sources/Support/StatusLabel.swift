import DesignSystem
import SwiftUI

struct StatusLabel: View {
    let tone: StatusTone

    var body: some View {
        StatusMark(tone: tone)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(name))
    }

    private var name: LocalizedStringResource {
        switch tone {
        case .working:
            .statusWorking
        case .question:
            .statusQuestion
        case .failed:
            .statusFailed
        case .unread:
            .statusUnread
        }
    }
}

#Preview {
    StatusLabel(tone: .question)
}
