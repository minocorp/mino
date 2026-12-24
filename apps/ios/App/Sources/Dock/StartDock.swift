import DesignSystem
import MinoCore
import SwiftUI

struct StartDock: View {
    @Environment(HomeModel.self) private var home
    @Environment(NavigationModel.self) private var navigation
    @Environment(ComposersModel.self) private var composers
    @State private var isPlacing = false

    var body: some View {
        let model = composers.start
        DockSurface {
            LimitLine(computer: computer, agent: model.composer.choice?.agent)
            ComposerView(
                composer: model.composer,
                prompt: .composerStart,
                target: model.target,
                isSending: model.isStarting,
                send: start,
            ) {
                PlaceChip(model: model) {
                    isPlacing = true
                }
                ModelMenu(
                    choice: Bindable(model.composer).choice,
                    catalogs: agents,
                    limits: limits,
                )
            }
        }
        .onChange(of: home.computers, initial: true) { _, computers in
            model.prepare(computers)
        }
        .sheet(isPresented: $isPlacing) {
            PlaceView(model: model)
        }
    }

    private var computer: Computer? {
        composers.start.computer.flatMap(home.computer)
    }

    private var agents: [AgentCatalog] {
        computer?.agents ?? []
    }

    private var limits: [UsageLimit] {
        computer?.limits(for: composers.start.composer.choice?.agent, now: .now) ?? []
    }

    private func start() {
        Task {
            guard let ref = await composers.start.start(home.store) else { return }
            navigation.open(ref)
        }
    }
}

private struct PlaceChip: View {
    let model: StartModel
    let open: () -> Void
    @Environment(HomeModel.self) private var home

    var body: some View {
        Button(action: open) {
            ToolChip(title: title) {
                Image(systemName: symbol)
            }
        }
        .accessibilityLabel(Text(.placeTitle))
        .accessibilityValue(title)
        .accessibilityIdentifier(AccessibilityID.startPlace)
    }

    private var title: Text {
        let computer = model.computer.flatMap(home.computer)
        guard let project = computer?.projects.first(where: { $0.id == model.project }) else {
            return Text(.placeNoProject)
        }
        return Text(verbatim: project.name)
    }

    private var symbol: String {
        switch model.checkout {
        case .current:
            "folder"
        case .branch:
            "arrow.triangle.branch"
        case .worktree:
            "folder.badge.plus"
        }
    }
}

#Preview {
    StartDock()
        .environment(HomeModel(computers: [Sample.computer]))
        .environment(NavigationModel())
        .environment(ComposersModel())
}
