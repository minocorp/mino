import DesignSystem
import MinoCore
import SwiftUI

struct FolderPicker: View {
    let host: Computer
    let done: () -> Void
    @Environment(AppModel.self) private var app
    @State private var folder: Folder?
    @State private var failure: String?
    @State private var isNaming = false
    @State private var newName = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            FolderBar(
                folder: folder,
                canChoose: host.isLocal,
                newFolder: { isNaming = true },
                choose: chooseInFinder,
            )
            if isNaming {
                TextField(text: $newName, prompt: Text(.folderNamePrompt)) {
                    Text(.folderName)
                }
                .textFieldStyle(.roundedBorder)
                .onSubmit(create)
                .onExitCommand { isNaming = false }
                .padding([.horizontal, .top], Space.small)
            }
            FolderList(folder: folder, failure: failure, isAdded: isAdded) { open($0) }
            FolderFooter(label: addLabel, canAdd: canAdd, add: add)
        }
        .task { open(nil) }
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

    private func add() {
        guard let folder else { return }
        add(path: folder.path)
    }

    private func add(path: String) {
        guard let store = app.store else { return }
        Task {
            do throws(CoreError) {
                let project = try await store.addProject(at: path, on: host.computerID)
                app.place = Place(host: host.id, project: project.id)
                app.show(.newSession)
                done()
            } catch {
                app.toasts.fail(error)
            }
        }
    }

    private func chooseInFinder() {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.canCreateDirectories = true
        panel.allowsMultipleSelection = false
        guard panel.runModal() == .OK, let url = panel.url else { return }
        add(path: url.path(percentEncoded: false))
    }
}
