import DesignSystem
import MinoCore
import SwiftUI

struct PullRequestMark: View {
    let pullRequest: PullRequest

    var body: some View {
        HStack(spacing: Space.extraSmall) {
            Image(systemName: symbol)
            Text(verbatim: "#\(pullRequest.number)")
        }
        .font(.mino.footnote)
        .foregroundStyle(color)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(description))
    }

    private var symbol: String {
        switch pullRequest.state {
        case .draft, .open:
            "arrow.triangle.pull"
        case .merged:
            "arrow.triangle.merge"
        case .closed:
            "xmark.circle"
        }
    }

    private var color: Color {
        switch pullRequest.state {
        case .draft:
            .mino.mutedForeground
        case .open:
            .mino.success
        case .merged:
            .mino.merged
        case .closed:
            .mino.destructive
        }
    }

    private var description: LocalizedStringResource {
        switch pullRequest.state {
        case .draft:
            .pullRequestDraft(Int(pullRequest.number))
        case .open:
            .pullRequestOpen(Int(pullRequest.number))
        case .merged:
            .pullRequestMerged(Int(pullRequest.number))
        case .closed:
            .pullRequestClosed(Int(pullRequest.number))
        }
    }
}

#Preview {
    HStack(spacing: Space.medium) {
        PullRequestMark(
            pullRequest: PullRequest(number: 42, url: "https://example.com/42", state: .open)
        )
        PullRequestMark(
            pullRequest: PullRequest(number: 43, url: "https://example.com/43", state: .draft)
        )
        PullRequestMark(
            pullRequest: PullRequest(number: 44, url: "https://example.com/44", state: .merged)
        )
        PullRequestMark(
            pullRequest: PullRequest(number: 45, url: "https://example.com/45", state: .closed)
        )
    }
    .padding(Space.large)
}
