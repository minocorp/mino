import DesignSystem
import SwiftUI

struct ShortcutsSheet: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(alignment: .leading, spacing: Space.medium) {
            Text(.shortcutsTitle)
                .font(.mino.title.weight(.semibold))
            VStack(spacing: 0) {
                ForEach(Self.rows, id: \.keys) { row in
                    HStack {
                        Text(row.label)
                        Spacer(minLength: Space.large)
                        HStack(spacing: Space.extraSmall) {
                            ForEach(row.keys, id: \.self) { key in
                                Kbd(keys: key)
                            }
                        }
                    }
                    .frame(height: Self.rowHeight)
                }
            }
            HStack {
                Spacer()
                Button(.shortcutsDone) {
                    dismiss()
                }
                .buttonStyle(.mino(.primary))
                .keyboardShortcut(.defaultAction)
            }
        }
        .padding(Space.extraLarge)
        .frame(width: Self.width)
        .presentationBackground(.mino.background)
    }

    private struct Row {
        let label: LocalizedStringResource
        let keys: [String]
    }

    private static let rows = [
        Row(label: .shortcutNewSession, keys: ["⌘", "N"]),
        Row(label: .shortcutSearch, keys: ["⌘", "K"]),
        Row(label: .shortcutMove, keys: ["↑", "↓"]),
        Row(label: .shortcutSidebar, keys: ["⌘", "B"]),
        Row(label: .shortcutBack, keys: ["⌘", "["]),
        Row(label: .shortcutForward, keys: ["⌘", "]"]),
        Row(label: .shortcutPanel, keys: ["⌘", "J"]),
        Row(label: .shortcutTerminal, keys: ["⌘", "T"]),
        Row(label: .shortcutSend, keys: ["↩"]),
        Row(label: .shortcutNewLine, keys: ["⇧", "↩"]),
        Row(label: .shortcutStop, keys: ["⌘", "."]),
        Row(label: .shortcutSettings, keys: ["⌘", ","]),
        Row(label: .shortcutShortcuts, keys: ["⌘", "/"]),
    ]
    private static let width: CGFloat = 400
    private static let rowHeight: CGFloat = 36
}
