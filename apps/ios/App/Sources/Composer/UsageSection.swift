import MinoCore
import SwiftUI

struct UsageSection: View {
    let context: ContextUsage?
    let limits: [UsageLimit]

    var body: some View {
        Section {
            if let context {
                UsageItem(title: UsageText.context(context), detail: UsageText.tokens(context))
            }
            ForEach(limits) { limit in
                UsageItem(
                    title: UsageText.used(limit),
                    detail: UsageText.resets(limit, now: .now),
                )
            }
        }
    }
}

private struct UsageItem: View {
    let title: LocalizedStringResource
    let detail: LocalizedStringResource?

    var body: some View {
        Button {
        } label: {
            Text(title)
            if let detail {
                Text(detail)
            }
        }
        .disabled(true)
    }
}

#Preview {
    Menu {
        UsageSection(context: Sample.context, limits: Sample.limits)
    } label: {
        Image(systemName: "gauge")
    }
}
