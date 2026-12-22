import DesignSystem
import MinoCore
import SwiftUI

struct RemoteFolderPicker: View {
    let host: Computer
    let done: () -> Void
    @Environment(AppModel.self) private var app
    @State private var folder: Folder?
    @State private var failure: String?
    @State private var query = ""
    @State private var isNaming = false
    @State private var newName = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            RemotePathBar(
                folder: folder,
                query: $query,
                goUp: { if let parent = folder?.parent { open(parent) } },
                jump: { open($0) },
            )
            if isNaming {
                NewFolderField(name: $newName, create: create) {
                    isNaming = false
                }
            }
            RemoteFolderList(
                folders: filteredFolders,
                failure: failure,
                isAdded: isAdded,
                open: { open($0) },
                quickAdd: { add(path: $0) },
            )
            RemoteFolderFooter(
                label: addLabel,
                canAdd: canAdd,
                canCreate: folder != nil,
                newFolder: { isNaming = true },
                add: addCurrent,
            )
        }
        .task { open(nil) }
    }

    private var filteredFolders: [Subfolder] {
        let all = folder?.folders ?? []
        let words = query.trimmed
        guard !words.isEmpty, !words.hasPrefix("/"), !words.hasPrefix("~") else { return all }
        return all.filter { $0.name.localizedStandardContains(words) }
    }

    private var canAdd: Bool {
        guard let folder else { return false }
        return !folder.isHome && !isAdded(folder.path)
    }

    private var addLabel: LocalizedStringResource {
        guard let folder, !folder.isHome else { return .addChoose }
        return isAdded(folder.path) ? .addAlready : .addNamed(FilePath.name(folder.path))
    }

    private func isAdded(_ path: String) -> Bool {
        host.projects.contains { $0.path == path }
    }

    private func open(_ path: String?) {
        isNaming = false
        query = ""
        guard let store = app.store else { return }
        Task {
            do throws(CoreError) {
                if let path {
                    folder = try await store.folder(at: path, on: host.computerID)
                } else {
                    folder = try await store.homeFolder(on: host.computerID)
                }
                failure = nil
            } catch {
                failure = error.message
            }
        }
    }

    private func create() {
        let name = newName.trimmed
        guard !name.isEmpty, let folder, let store = app.store else { return }
        Task {
            do throws(CoreError) {
                let made = try await store.createFolder(
                    named: name,
                    in: folder.path,
                    on: host.computerID,
                )
                newName = ""
                open(made.path)
            } catch {
                failure = error.message
            }
        }
    }

    private func addCurrent() {
        guard let folder else { return }
        add(path: folder.path)
    }

    private func add(path: String) {
        app.addProjects(paths: [path], on: host, onAdded: done)
    }
}

private struct RemotePathBar: View {
    let folder: Folder?
    @Binding var query: String
    let goUp: () -> Void
    let jump: (String) -> Void

    var body: some View {
        HStack(spacing: Space.extraSmall + 2) {
            if folder?.parent != nil {
                IconButton(symbol: "chevron.left", label: .folderBack, side: Self.backSide) {
                    goUp()
                }
            }
            if let label = folder?.label {
                Text(verbatim: label)
                    .font(.mino.caption)
                    .foregroundStyle(.mino.mutedForeground)
                    .lineLimit(1)
                    .truncationMode(.head)
                    .help(Text(verbatim: folder?.path ?? ""))
                Text(verbatim: "/")
                    .font(.mino.caption)
                    .foregroundStyle(.mino.mutedForeground.opacity(Self.slashOpacity))
            }
            TextField(text: $query, prompt: Text(.folderFilterPrompt)) {
                Text(.folderFilterPrompt)
            }
            .textFieldStyle(.plain)
            .onSubmit {
                let target = query.trimmed
                if target.hasPrefix("/") || target.hasPrefix("~") {
                    jump(target)
                }
            }
        }
        .padding(.horizontal, Space.small)
        .frame(height: Self.height)
        .background(.mino.background, in: .rect(cornerRadius: Radius.large))
        .overlay {
            RoundedRectangle(cornerRadius: Radius.large)
                .strokeBorder(.mino.input)
        }
        .padding(.horizontal, Space.large + Space.extraSmall)
        .padding(.bottom, Space.small + 2)
    }

    private static let height: CGFloat = 34
    private static let backSide: CGFloat = 22
    private static let slashOpacity = 0.45
}

private struct NewFolderField: View {
    @Binding var name: String
    let create: () -> Void
    let cancel: () -> Void
    @FocusState private var isFocused: Bool

    var body: some View {
        TextField(text: $name, prompt: Text(.folderNamePrompt)) {
            Text(.folderName)
        }
        .textFieldStyle(.plain)
        .focused($isFocused)
        .padding(.horizontal, Space.small + 2)
        .frame(height: Self.height)
        .background(.mino.background, in: .rect(cornerRadius: Radius.medium))
        .overlay {
            RoundedRectangle(cornerRadius: Radius.medium)
                .strokeBorder(.mino.input)
        }
        .onSubmit(create)
        .onExitCommand(perform: cancel)
        .onAppear { isFocused = true }
        .padding(.horizontal, Space.large + Space.extraSmall)
        .padding(.bottom, Space.small)
    }

    private static let height: CGFloat = 32
}

private struct RemoteFolderList: View {
    let folders: [Subfolder]
    let failure: String?
    let isAdded: (String) -> Bool
    let open: (String) -> Void
    let quickAdd: (String) -> Void

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 1) {
                if let failure {
                    Text(verbatim: failure)
                        .foregroundStyle(.mino.destructive)
                        .padding(.horizontal, Space.small)
                        .padding(.vertical, Space.small)
                }
                ForEach(folders, id: \.path) { inner in
                    RemoteFolderRow(
                        folder: inner,
                        isAdded: isAdded(inner.path),
                        open: { open(inner.path) },
                        quickAdd: { quickAdd(inner.path) },
                    )
                }
                if failure == nil, folders.isEmpty {
                    Text(.folderEmpty)
                        .foregroundStyle(.mino.mutedForeground)
                        .padding(.horizontal, Space.small)
                        .padding(.vertical, Space.small)
                }
            }
            .padding(.horizontal, Space.medium)
            .padding(.bottom, Space.small)
        }
        .frame(height: Self.height)
    }

    private static let height: CGFloat = 220
}

private struct RemoteFolderRow: View {
    let folder: Subfolder
    let isAdded: Bool
    let open: () -> Void
    let quickAdd: () -> Void
    @State private var isHovered = false

    var body: some View {
        ZStack(alignment: .trailing) {
            Button(action: open) {
                HStack(spacing: Space.small) {
                    Image(systemName: "folder")
                        .foregroundStyle(.mino.mutedForeground)
                    Text(verbatim: folder.name)
                        .lineLimit(1)
                    if folder.isGit {
                        Text(.folderGit)
                            .font(.mino.caption)
                            .foregroundStyle(.mino.mutedForeground)
                            .padding(.horizontal, Space.extraSmall + 2)
                            .padding(.vertical, 1)
                            .background(.mino.muted, in: .rect(cornerRadius: Radius.small))
                    }
                    Spacer(minLength: Space.small)
                    if isAdded {
                        Text(.folderAdded)
                            .font(.mino.caption)
                            .foregroundStyle(.mino.mutedForeground)
                    } else if !isHovered {
                        Image(systemName: "chevron.right")
                            .font(.system(size: Self.chevron, weight: .medium))
                            .foregroundStyle(.mino.mutedForeground)
                    }
                }
                .padding(.horizontal, Space.small)
                .frame(height: Self.height)
            }
            .buttonStyle(.surface(cornerRadius: Radius.medium, fill: .mino.accent))
            if isHovered, !isAdded {
                Button(.folderQuickAdd, action: quickAdd)
                    .buttonStyle(.mino(.inverted, size: .extraSmall))
                    .padding(.trailing, Space.small)
            }
        }
        .onHover { isHovered = $0 }
        .animation(.easeOut(duration: Self.hoverAnimation), value: isHovered)
    }

    private static let height: CGFloat = 32
    private static let chevron: CGFloat = 10
    private static let hoverAnimation = 0.1
}

private struct RemoteFolderFooter: View {
    let label: LocalizedStringResource
    let canAdd: Bool
    let canCreate: Bool
    let newFolder: () -> Void
    let add: () -> Void

    var body: some View {
        HStack(spacing: Space.small) {
            Button(.folderNew, action: newFolder)
                .buttonStyle(.mino(.ghost, size: .compact))
                .disabled(!canCreate)
            Spacer(minLength: Space.small)
            Button(label, action: add)
                .buttonStyle(.mino(.inverted, size: .compact))
                .keyboardShortcut(.defaultAction)
                .disabled(!canAdd)
        }
        .padding(.horizontal, Space.large)
        .padding(.vertical, Space.medium)
        .background(.mino.sidebar)
        .overlay(alignment: .top) {
            Rectangle()
                .fill(.mino.border)
                .frame(height: 1)
        }
    }
}
