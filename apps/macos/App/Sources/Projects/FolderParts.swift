import DesignSystem
import MinoCore
import SwiftUI

struct FolderBar: View {
    let folder: Folder?
    let canChoose: Bool
    let newFolder: () -> Void
    let choose: () -> Void

    var body: some View {
        HStack(spacing: Space.medium) {
            Text(verbatim: folder?.label ?? "")
                .foregroundStyle(.mino.mutedForeground)
                .lineLimit(1)
                .truncationMode(.head)
                .help(Text(verbatim: folder?.path ?? ""))
                .frame(maxWidth: .infinity, alignment: .leading)
            if canChoose {
                Button(.folderFinder, action: choose)
                    .buttonStyle(.mino(.ghost, size: .extraSmall))
            }
            Button(.folderNew, action: newFolder)
                .buttonStyle(.mino(.ghost, size: .extraSmall))
                .disabled(folder == nil)
        }
        .padding(.leading, Space.extraLarge)
        .padding(.trailing, Space.small)
        .frame(height: Self.height)
        .overlay(alignment: .top) { Divider() }
        .overlay(alignment: .bottom) { Divider() }
    }

    private static let height: CGFloat = 36
}

struct FolderList: View {
    let folder: Folder?
    let failure: String?
    let isAdded: (String) -> Bool
    let open: (String) -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                if let parent = folder?.parent {
                    ListButton {
                        open(parent)
                    } label: {
                        Image(systemName: "chevron.left")
                        Text(.folderBack)
                    }
                    .foregroundStyle(.mino.mutedForeground)
                }
                if let failure {
                    Text(verbatim: failure)
                        .foregroundStyle(.mino.destructive)
                        .padding(.horizontal, Space.medium)
                        .padding(.vertical, Space.small)
                }
                ForEach(folder?.folders ?? [], id: \.path) { inner in
                    FolderRow(folder: inner, isAdded: isAdded(inner.path)) {
                        open(inner.path)
                    }
                }
                if folder?.folders.isEmpty == true {
                    Text(.folderEmpty)
                        .foregroundStyle(.mino.mutedForeground)
                        .padding(.horizontal, Space.medium)
                        .padding(.vertical, Space.small)
                }
            }
            .padding(Space.small)
        }
        .frame(height: Self.height)
    }

    private static let height: CGFloat = 224
}

private struct FolderRow: View {
    let folder: Subfolder
    let isAdded: Bool
    let open: () -> Void

    var body: some View {
        ListButton(action: open) {
            Image(systemName: "folder")
                .foregroundStyle(.mino.mutedForeground)
            Text(verbatim: folder.name)
                .lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
            if isAdded {
                Text(.folderAdded)
                    .font(.mino.caption)
                    .foregroundStyle(.mino.mutedForeground)
            } else if folder.isGit {
                Text(.folderGit)
                    .font(.mino.caption)
                    .foregroundStyle(.mino.mutedForeground)
            }
            Image(systemName: "chevron.right")
                .font(.system(size: Self.chevron, weight: .semibold))
                .foregroundStyle(.mino.mutedForeground)
        }
    }

    private static let chevron: CGFloat = 10
}

struct FolderFooter: View {
    let label: LocalizedStringResource
    let canAdd: Bool
    let add: () -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        HStack(spacing: Space.small) {
            Spacer()
            Button(.cancel) {
                dismiss()
            }
            .buttonStyle(.mino(.ghost))
            .keyboardShortcut(.cancelAction)
            Button(label, action: add)
                .buttonStyle(.mino(.primary))
                .keyboardShortcut(.defaultAction)
                .disabled(!canAdd)
        }
        .padding(Space.medium)
        .overlay(alignment: .top) { Divider() }
    }
}
