import DesignSystem
import MinoCore
import PhotosUI
import SwiftUI

struct WhereSection: View {
    @Bindable var model: NewSessionModel
    let computers: [Computer]

    var body: some View {
        Section {
            Picker(selection: $model.computer) {
                ForEach(computers) { computer in
                    Text(verbatim: computer.shownName)
                        .tag(Optional(computer.computerID))
                }
            } label: {
                Label(.newSessionComputer, systemImage: "laptopcomputer")
            }
            .accessibilityIdentifier(AccessibilityID.newSessionComputer)
            Picker(selection: $model.project) {
                Text(.newSessionNoProject)
                    .tag(String?.none)
                ForEach(projects) { project in
                    Text(verbatim: project.name)
                        .tag(Optional(project.id))
                }
            } label: {
                Label(.newSessionProject, systemImage: "folder")
            }
            .accessibilityIdentifier(AccessibilityID.newSessionProject)
        } header: {
            Text(.newSessionWhere)
        }
    }

    private var projects: [Project] {
        computers.first { $0.computerID == model.computer }?.projects ?? []
    }
}

struct CheckoutSection: View {
    @Bindable var model: NewSessionModel
    let project: Project

    var body: some View {
        Section {
            Picker(selection: $model.checkout) {
                Text(.newSessionCurrentBranch(project.branch ?? ""))
                    .tag(CheckoutChoice.current)
                ForEach(model.branches.filter { $0 != project.branch }, id: \.self) { branch in
                    Text(verbatim: branch)
                        .tag(CheckoutChoice.branch(branch))
                }
                Text(.newSessionWorktree)
                    .tag(CheckoutChoice.worktree)
            } label: {
                Label(.newSessionBranch, systemImage: "arrow.triangle.branch")
            }
            .accessibilityIdentifier(AccessibilityID.newSessionCheckout)
        } header: {
            Text(.newSessionWorkOn)
        } footer: {
            Text(footer)
        }
    }

    private var footer: LocalizedStringResource {
        switch model.checkout {
        case .current:
            .newSessionCurrentFootnote
        case .branch:
            .newSessionBranchFootnote
        case .worktree:
            .newSessionWorktreeFootnote
        }
    }
}

struct PhotoRow: View {
    let composer: ComposerModel
    let attach: ([PhotosPickerItem]) async -> Void
    @State private var items: [PhotosPickerItem] = []

    var body: some View {
        HStack(spacing: Space.small) {
            PhotosPicker(selection: $items, maxSelectionCount: Self.limit, matching: .images) {
                Label(.composerAttach, systemImage: "photo.badge.plus")
            }
            Spacer()
            if composer.uploading > 0 {
                ProgressView()
            } else if !composer.attachments.isEmpty {
                Text(.messagePhotos(composer.attachments.count))
                    .foregroundStyle(.mino.mutedForeground)
            }
        }
        .task(id: items) {
            guard !items.isEmpty else { return }
            await attach(items)
            items = []
        }
    }

    private static let limit = 4
}

extension Computer {
    var shownName: String {
        name.isEmpty ? String(localized: .computersThisComputer) : name
    }
}

#Preview {
    Form {
        WhereSection(model: NewSessionModel(), computers: [Sample.computer])
        CheckoutSection(model: NewSessionModel(), project: Sample.project)
    }
}
