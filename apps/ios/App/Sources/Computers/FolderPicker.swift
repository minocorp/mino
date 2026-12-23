import DesignSystem
import MinoCore
import SwiftUI

struct FolderPicker: View {
    let computer: ComputerID
    @State private var folder: Folder?
    @State private var failure: CoreError?
    @State private var isAdding = false
    @Environment(HomeModel.self) private var home
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                if let folder {
                    if let parent = folder.parent {
                        FolderRow(symbol: "arrow.up", name: Text(.folderUp)) {
                            open(parent)
                        }
                    }
                    ForEach(folder.folders, id: \.path) { subfolder in
                        FolderRow(
                            symbol: subfolder.isGit ? "folder.fill" : "folder",
                            name: Text(verbatim: subfolder.name),
                        ) {
                            open(subfolder.path)
                        }
                    }
                }
            }
            .listStyle(.plain)
            .id(folder?.path)
            .overlay {
                if folder == nil {
                    ProgressView()
                }
            }
            .navigationTitle(Text(.computerAddProject))
            .navigationSubtitle(Text(verbatim: folder?.label ?? ""))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(role: .cancel) {
                        dismiss()
                    }
                    .accessibilityIdentifier(AccessibilityID.folderCancel)
                }
            }
            .scrollEdgeEffectStyle(.soft, for: .all)
            .safeAreaBar(edge: .bottom) {
                Button(action: add) {
                    Text(.folderAdd(FilePath.name(folder?.path ?? "")))
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.minoPrimary)
                .disabled(isAdding || folder == nil || folder?.isHome == true)
                .padding(.horizontal, Space.large)
                .padding(.bottom, Space.small)
                .accessibilityIdentifier(AccessibilityID.folderAdd)
            }
        }
        .failureAlert($failure)
        .task {
            await loadHome()
        }
    }

    private func open(_ path: String) {
        Task {
            await load(path)
        }
    }

    private func load(_ path: String) async {
        guard let store = home.store else { return }
        do throws(CoreError) {
            folder = try await store.folder(at: path, on: computer)
        } catch {
            failure = error
        }
    }

    private func loadHome() async {
        guard let store = home.store else { return }
        do throws(CoreError) {
            folder = try await store.homeFolder(on: computer)
        } catch {
            failure = error
        }
    }

    private func add() {
        guard let folder, let store = home.store else { return }
        isAdding = true
        Task {
            do throws(CoreError) {
                _ = try await store.addProject(at: folder.path, on: computer)
                dismiss()
            } catch {
                failure = error
            }
            isAdding = false
        }
    }
}

private struct FolderRow: View {
    let symbol: String
    let name: Text
    let open: () -> Void

    var body: some View {
        Button(action: open) {
            HStack(spacing: Space.medium) {
                Image(systemName: symbol)
                    .foregroundStyle(.mino.mutedForeground)
                    .frame(width: Space.extraLarge)
                    .accessibilityHidden(true)
                name
                    .font(.mino.body)
                    .foregroundStyle(.mino.foreground)
                    .lineLimit(1)
                Spacer(minLength: 0)
            }
            .contentShape(.rect)
        }
        .accessibilityIdentifier(AccessibilityID.folderRow)
    }
}

#Preview {
    FolderPicker(computer: Sample.ref.computer)
        .environment(HomeModel())
}
