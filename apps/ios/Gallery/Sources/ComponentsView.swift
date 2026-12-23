import DesignSystem
import SwiftUI

struct ComponentsView: View {
    var body: some View {
        List {
            Section {
                StatusRow(tone: .working, name: "Working")
                StatusRow(tone: .question, name: "Question")
                StatusRow(tone: .failed, name: "Failed")
                StatusRow(tone: .unread, name: "Unread")
            } header: {
                Text(verbatim: "Status")
            }
            Section {
                ShimmerText(Text(verbatim: "Reading link.rs"))
                ButtonRow()
                ButtonRow()
                    .disabled(true)
            } header: {
                Text(verbatim: "Actions")
            }
        }
        .safeAreaBar(edge: .bottom) {
            SampleDock()
        }
        .navigationTitle(Text(verbatim: "Components"))
    }
}

private struct StatusRow: View {
    let tone: StatusTone
    let name: String

    var body: some View {
        HStack(spacing: Space.medium) {
            StatusMark(tone: tone)
            Text(verbatim: name)
                .font(.mino.body)
        }
    }
}

private struct ButtonRow: View {
    var body: some View {
        HStack(spacing: Space.medium) {
            Button {
            } label: {
                Text(verbatim: "Continue")
            }
            .buttonStyle(.minoPrimary)
            Button {
            } label: {
                Text(verbatim: "Later")
            }
            .buttonStyle(.minoSecondary)
            RoundIcon(symbol: "arrow.up", isFilled: true)
        }
    }
}

private struct SampleDock: View {
    var body: some View {
        DockSurface {
            HStack {
                RoundIcon(symbol: "plus")
                Text(verbatim: "Reply")
                    .font(.mino.body)
                    .foregroundStyle(.mino.mutedForeground)
                Spacer()
            }
        }
    }
}

#Preview {
    NavigationStack {
        ComponentsView()
    }
}
