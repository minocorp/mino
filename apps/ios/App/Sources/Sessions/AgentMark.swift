import DesignSystem
import MinoCore
import SwiftUI

struct AgentMark: View {
    let agent: Agent

    var body: some View {
        image
            .resizable()
            .scaledToFit()
            .foregroundStyle(.mino.foreground)
            .accessibilityLabel(Text(name))
    }

    private var image: Image {
        switch agent {
        case .claude:
            Image(.agentClaude)
        case .codex:
            Image(.agentCodex)
        }
    }

    private var name: LocalizedStringResource {
        switch agent {
        case .claude:
            .agentNameClaude
        case .codex:
            .agentNameCodex
        }
    }
}

struct AgentAvatar: View {
    let agent: Agent

    var body: some View {
        AgentMark(agent: agent)
            .padding(Self.inset)
            .frame(width: Self.size, height: Self.size)
            .background(.mino.muted, in: .circle)
    }

    private static let size = TouchTarget.minimum - Space.extraSmall
    private static let inset = Space.small + Space.extraSmall / 2
}

#Preview {
    HStack {
        AgentAvatar(agent: .claude)
        AgentAvatar(agent: .codex)
    }
}
