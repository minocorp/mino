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

#Preview {
    HStack {
        AgentMark(agent: .claude)
        AgentMark(agent: .codex)
    }
    .frame(height: Space.section)
}
