import MinoCore
import SwiftUI

struct SessionMenuItems: View {
    let item: InboxItem
    @Binding var renaming: String?
    @Binding var isDeleting: Bool
    @Environment(HomeModel.self) private var home
    @Environment(NavigationModel.self) private var navigation

    var body: some View {
        Button(.sessionReviewWithOther, systemImage: "sparkles") {
            Task {
                guard let ref = await home.reviewWithOtherAgent(item) else { return }
                navigation.open(ref)
            }
        }
        .disabled(home.otherChoice(than: item) == nil)
        Divider()
        Button(
            item.session.isPinned ? .sessionUnpin : .sessionPin,
            systemImage: item.session.isPinned ? "pin.slash" : "pin",
        ) {
            home.setPinned(!item.session.isPinned, item.id)
        }
        if item.session.isUnread {
            Button(.sessionMarkRead, systemImage: "envelope.open") {
                home.confirm(item.id)
            }
        } else {
            Button(.sessionMarkUnread, systemImage: "envelope.badge") {
                navigation.close(item.id)
                home.markUnread(item.id)
            }
        }
        Button(.sessionRename, systemImage: "pencil") {
            renaming = item.session.title
        }
        Divider()
        if item.session.isArchived {
            Button(.sessionUnarchive, systemImage: "tray.and.arrow.up") {
                home.setArchived(false, item.id)
            }
        } else {
            Button(.sessionArchive, systemImage: "archivebox") {
                navigation.close(item.id)
                home.setArchived(true, item.id)
            }
        }
        Button(.sessionDelete, systemImage: "trash", role: .destructive) {
            isDeleting = true
        }
    }
}

struct SessionMenuPrompts: ViewModifier {
    let item: InboxItem
    @Binding var renaming: String?
    @Binding var isDeleting: Bool
    @Environment(NavigationModel.self) private var navigation
    @Environment(HomeModel.self) private var home

    func body(content: Content) -> some View {
        content
            .alert(Text(.sessionRename), isPresented: isRenaming) {
                TextField(text: title) {
                    Text(.sessionName)
                }
                .accessibilityIdentifier(AccessibilityID.sessionName)
                Button(.sessionRenameConfirm) {
                    home.rename(item.id, to: renaming ?? "")
                }
                .accessibilityIdentifier(AccessibilityID.sessionRenameConfirm)
                Button(role: .cancel) {}
            }
            .confirmationDialog(
                Text(.sessionDeleteTitle),
                isPresented: $isDeleting,
                titleVisibility: .visible,
            ) {
                Button(.sessionDelete, role: .destructive) {
                    navigation.close(item.id)
                    home.delete(item.id)
                }
                .accessibilityIdentifier(AccessibilityID.sessionDelete)
            } message: {
                Text(deleteMessage)
            }
    }

    private var deleteMessage: LocalizedStringResource {
        let isWorking = item.session.status == .working
        if item.session.worktreeBranch != nil {
            return isWorking
                ? .sessionDeleteWorkingWorktreeMessage
                : .sessionDeleteWorktreeMessage
        }
        return isWorking ? .sessionDeleteWorkingMessage : .sessionDeleteMessage
    }

    private var isRenaming: Binding<Bool> {
        Binding {
            renaming != nil
        } set: { isShown in
            if !isShown {
                renaming = nil
            }
        }
    }

    private var title: Binding<String> {
        Binding {
            renaming ?? ""
        } set: { title in
            renaming = title
        }
    }
}

private struct SessionContextMenu: ViewModifier {
    let item: InboxItem
    @State private var renaming: String?
    @State private var isDeleting = false

    func body(content: Content) -> some View {
        content
            .contextMenu {
                if !item.isOffline {
                    SessionMenuItems(item: item, renaming: $renaming, isDeleting: $isDeleting)
                }
            }
            .modifier(
                SessionMenuPrompts(item: item, renaming: $renaming, isDeleting: $isDeleting)
            )
    }
}

extension View {
    func sessionMenu(_ item: InboxItem) -> some View {
        modifier(SessionContextMenu(item: item))
    }
}

#Preview {
    SessionLine(item: Sample.item)
        .sessionMenu(Sample.item)
        .environment(HomeModel())
        .environment(NavigationModel())
}
