import AppKit
import DesignSystem
import MinoCore
import SwiftUI

struct AgentMark: View {
    let agent: Agent

    var body: some View {
        image
            .resizable()
            .scaledToFit()
            .accessibilityLabel(Text(name))
    }

    static func menuImage(for agent: Agent) -> NSImage {
        let source =
            switch agent {
            case .claude:
                MinoAsset.agentClaude.image
            case .codex:
                MinoAsset.agentCodex.image
            }
        guard let copy = source.copy() as? NSImage else { return source }
        copy.size = NSSize(width: Self.menuSide, height: Self.menuSide)
        return copy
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

    private static let menuSide: CGFloat = 14
}
