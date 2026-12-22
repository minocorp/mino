import DesignSystem
import MinoCore
import SwiftUI
import UniformTypeIdentifiers

struct AddProjectModal: View {
    @Environment(AppModel.self) private var app
    @State private var chosen = Place.localHost

    var body: some View {
        let host = app.computers.first { $0.id == chosen } ?? app.computers.first
        ZStack {
            Color.black.opacity(Self.scrimOpacity)
                .ignoresSafeArea()
                .onTapGesture { app.isAddingProject = false }
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Text(.addProjectTitle)
                        .font(.mino.title.weight(.medium))
                    Spacer(minLength: Space.small)
                    IconButton(symbol: "xmark", label: .cancel) {
                        app.isAddingProject = false
                    }
                    .keyboardShortcut(.cancelAction)
                }
                .padding(.horizontal, Space.large + Space.extraSmall)
                .padding(.top, Space.large)
                .padding(.bottom, Space.medium)
                if app.computers.count > 1 {
                    HostTabs(chosen: $chosen)
                }
                if let host {
                    AddProjectBody(host: host) {
                        app.isAddingProject = false
                    }
                    .id(host.id)
                }
            }
            .frame(maxWidth: Self.maxWidth)
            .background(.mino.popover, in: .rect(cornerRadius: Self.cornerRadius))
            .overlay {
                RoundedRectangle(cornerRadius: Self.cornerRadius)
                    .strokeBorder(.mino.border)
            }
            .shadow(
                color: .black.opacity(Self.shadowOpacity),
                radius: Self.shadowRadius,
                y: Self.shadowDrop,
            )
            .padding(Space.extraLarge)
        }
        .onExitCommand { app.isAddingProject = false }
    }

    private static let maxWidth: CGFloat = 500
    private static let cornerRadius: CGFloat = 12
    private static let scrimOpacity = 0.45
    private static let shadowOpacity = 0.34
    private static let shadowRadius: CGFloat = 28
    private static let shadowDrop: CGFloat = 12
}

private struct HostTabs: View {
    @Binding var chosen: String
    @Environment(AppModel.self) private var app

    var body: some View {
        Group {
            if app.computers.count <= Self.segmentedLimit {
                HStack(spacing: Self.gap) {
                    ForEach(app.computers) { computer in
                        HostTabButton(
                            computer: computer,
                            isSelected: computer.id == chosen,
                            fillsWidth: true,
                        ) {
                            chosen = computer.id
                        }
                    }
                }
            } else {
                ScrollView(.horizontal) {
                    HStack(spacing: Self.gap) {
                        ForEach(app.computers) { computer in
                            HostTabButton(
                                computer: computer,
                                isSelected: computer.id == chosen,
                                fillsWidth: false,
                            ) {
                                chosen = computer.id
                            }
                        }
                    }
                }
                .scrollIndicators(.never)
            }
        }
        .padding(Self.trackInset)
        .background(.mino.background, in: .rect(cornerRadius: Radius.large))
        .overlay {
            RoundedRectangle(cornerRadius: Radius.large)
                .strokeBorder(.mino.border)
        }
        .padding(.horizontal, Space.large + Space.extraSmall)
        .padding(.bottom, Space.medium + 2)
    }

    private static let segmentedLimit = 3
    private static let trackInset: CGFloat = 3
    private static let gap: CGFloat = 3
}

private struct HostTabButton: View {
    let computer: Computer
    let isSelected: Bool
    let fillsWidth: Bool
    let pick: () -> Void

    var body: some View {
        Button(action: pick) {
            HStack(spacing: Space.extraSmall + 2) {
                if computer.isLocal {
                    Image(systemName: "laptopcomputer")
                        .font(.system(size: Self.symbolSize))
                } else {
                    Circle()
                        .fill(computer.isOffline ? Color.mino.mutedForeground : .mino.success)
                        .frame(width: Self.dotSide, height: Self.dotSide)
                }
                Text(verbatim: computer.name)
                    .fontWeight(isSelected ? .medium : .regular)
                    .lineLimit(1)
            }
            .foregroundStyle(isSelected ? Color.mino.foreground : .mino.mutedForeground)
            .padding(.horizontal, Space.medium)
            .frame(maxWidth: fillsWidth ? .infinity : nil)
            .frame(height: Self.height)
        }
        .buttonStyle(
            .surface(isSelected: isSelected, cornerRadius: Radius.medium, fill: .mino.accent)
        )
        .opacity(computer.isOffline ? Self.offlineOpacity : 1)
    }

    private static let height: CGFloat = 30
    private static let symbolSize: CGFloat = 12
    private static let dotSide: CGFloat = 5.5
    private static let offlineOpacity = 0.45
}

private struct AddProjectBody: View {
    let host: Computer
    let done: () -> Void

    var body: some View {
        if host.isOffline {
            OfflineNote(computer: host.computerID)
                .padding(.horizontal, Space.large + Space.extraSmall)
                .padding(.bottom, Space.large + Space.extraSmall)
        } else if host.isLocal {
            LocalProjectDropZone(host: host, done: done)
        } else {
            RemoteFolderPicker(host: host, done: done)
        }
    }
}

private struct LocalProjectDropZone: View {
    let host: Computer
    let done: () -> Void
    @Environment(AppModel.self) private var app
    @State private var isTargeted = false

    var body: some View {
        Button {
            app.pickLocalProjects(on: host, onAdded: done)
        } label: {
            VStack(spacing: Space.extraSmall + 2) {
                HStack(spacing: Space.small) {
                    Image(systemName: "plus")
                        .font(.system(size: Self.plusSize, weight: .medium))
                    Text(.folderFinder)
                        .fontWeight(.medium)
                }
                .foregroundStyle(.mino.foreground)
                Text(.addProjectDropHint)
                    .font(.mino.caption)
                    .foregroundStyle(.mino.mutedForeground)
            }
            .frame(maxWidth: .infinity)
            .frame(height: Self.height)
            .background(
                isTargeted ? Color.mino.accent : .mino.card,
                in: .rect(cornerRadius: Layout.insetCorner),
            )
            .overlay {
                RoundedRectangle(cornerRadius: Layout.insetCorner)
                    .strokeBorder(
                        isTargeted
                            ? Color.mino.foreground.opacity(Self.targetOpacity) : .mino.input,
                        style: StrokeStyle(lineWidth: 1, dash: [Self.dashLength]),
                    )
            }
        }
        .buttonStyle(.flat)
        .onDrop(of: [.fileURL], isTargeted: $isTargeted, perform: drop)
        .padding(.horizontal, Space.large + Space.extraSmall)
        .padding(.bottom, Space.large + Space.extraSmall)
    }

    private func drop(_ providers: [NSItemProvider]) -> Bool {
        let relevant = providers.filter {
            $0.hasItemConformingToTypeIdentifier(UTType.fileURL.identifier)
        }
        guard !relevant.isEmpty else { return false }
        Task {
            var paths: [String] = []
            for provider in relevant {
                if let url = await droppedFolder(from: provider) {
                    paths.append(url.path(percentEncoded: false))
                }
            }
            if !paths.isEmpty {
                app.addProjects(paths: paths, on: host, onAdded: done)
            }
        }
        return true
    }

    private func droppedFolder(from provider: NSItemProvider) async -> URL? {
        await withCheckedContinuation { continuation in
            _ = provider.loadObject(ofClass: URL.self) { url, _ in
                guard let url, url.hasDirectoryPath else {
                    continuation.resume(returning: nil)
                    return
                }
                continuation.resume(returning: url)
            }
        }
    }

    private static let height: CGFloat = 112
    private static let plusSize: CGFloat = 13
    private static let dashLength: CGFloat = 4
    private static let targetOpacity = 0.4
}
