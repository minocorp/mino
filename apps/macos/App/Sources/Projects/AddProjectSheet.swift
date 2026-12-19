import DesignSystem
import MinoCore
import SwiftUI

struct AddProjectSheet: View {
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    @State private var chosen = Place.localHost

    var body: some View {
        let host = app.computers.first { $0.id == chosen } ?? app.computers.first
        VStack(alignment: .leading, spacing: 0) {
            Text(.addProjectTitle)
                .font(.mino.title.weight(.semibold))
                .padding(.horizontal, Space.extraLarge)
                .padding(.top, Space.extraLarge)
                .padding(.bottom, Space.medium + 2)
            if app.computers.count > 1 {
                HostChips(chosen: $chosen)
            }
            if let host {
                if host.isOffline {
                    OfflineNote(computer: host.computerID)
                        .padding([.horizontal, .bottom], Space.extraLarge)
                } else {
                    FolderPicker(host: host) {
                        dismiss()
                    }
                    .id(host.id)
                }
            }
        }
        .frame(width: Self.width)
        .presentationBackground(.mino.background)
    }

    private static let width: CGFloat = 496
}

private struct HostChips: View {
    @Binding var chosen: String
    @Environment(AppModel.self) private var app

    var body: some View {
        HStack(spacing: Space.extraSmall) {
            ForEach(app.computers) { computer in
                Button {
                    chosen = computer.id
                } label: {
                    HStack(spacing: Space.extraSmall) {
                        Text(verbatim: computer.name)
                        if computer.isOffline {
                            Text(.badgeOffline)
                                .font(.mino.caption)
                                .fontWeight(.regular)
                        }
                    }
                    .foregroundStyle(
                        computer.id == chosen ? Color.mino.foreground : .mino.mutedForeground
                    )
                    .padding(.horizontal, Space.small + 2)
                    .frame(height: Layout.controlHeight)
                    .background(
                        computer.id == chosen ? Color.mino.accent : .clear,
                        in: .rect(cornerRadius: Radius.medium),
                    )
                }
                .buttonStyle(.plain)
                .disabled(computer.isOffline)
            }
        }
        .padding(.horizontal, Space.large)
        .padding(.bottom, Space.medium)
    }
}
