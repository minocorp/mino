import DesignSystem
import MinoCore
import SwiftUI

struct LimitLine: View {
    let computer: Computer?
    let agent: Agent?

    var body: some View {
        TimelineView(.everyMinute) { timeline in
            if let agent, let limit = nearest(at: timeline.date) {
                VStack(spacing: 0) {
                    HStack(spacing: Space.small) {
                        AgentMark(agent: agent)
                            .frame(width: Space.large, height: Space.large)
                        Text(UsageText.used(limit))
                            .lineLimit(1)
                        Spacer(minLength: Space.small)
                        if let resets = UsageText.resets(limit, now: timeline.date) {
                            Text(resets)
                                .font(.mino.footnote)
                                .foregroundStyle(.mino.mutedForeground)
                                .fixedSize()
                        }
                    }
                    .font(.mino.callout)
                    .padding(.horizontal, Space.large)
                    .frame(minHeight: TouchTarget.minimum)
                    .accessibilityElement(children: .combine)
                    Hairline()
                }
            }
        }
    }

    private func nearest(at now: Date) -> UsageLimit? {
        computer?.limits(for: agent, now: now)
            .filter(\.isNear)
            .max { $0.usedPercent < $1.usedPercent }
    }
}

#Preview {
    DockSurface {
        LimitLine(computer: Sample.computer, agent: .claude)
    }
}
