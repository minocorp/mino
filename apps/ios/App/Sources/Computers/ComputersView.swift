import DesignSystem
import MinoCore
import SwiftUI

struct ComputersView: View {
    @Environment(HomeModel.self) private var home
    @State private var adding = AddComputerModel()

    var body: some View {
        SettingsList {
            Section {
                ForEach(home.computers) { computer in
                    NavigationLink(value: Route.computer(computer.computerID)) {
                        ComputerRow(computer: computer)
                    }
                    .accessibilityIdentifier(AccessibilityID.computersRow)
                }
            }
            Section {
                AddComputerButtons(model: adding)
            } header: {
                Text(.computersAdd)
                    .font(.mino.footnoteMedium)
            } footer: {
                Text(.computersFootnote)
                    .font(.mino.footnote)
            }
            AlertsSection()
        }
        .navigationTitle(Text(.computersTitle))
        .navigationBarTitleDisplayMode(.inline)
        .addComputerFlows(adding, store: home.store)
    }
}

private struct AddComputerButtons: View {
    let model: AddComputerModel

    var body: some View {
        if QRScannerView.isAvailable {
            Button(.computersScan, systemImage: "qrcode.viewfinder") {
                model.isScanning = true
            }
            .accessibilityIdentifier(AccessibilityID.computersScan)
        }
        Button(.computersAddress, systemImage: "keyboard") {
            model.isEnteringAddress = true
        }
        .accessibilityIdentifier(AccessibilityID.computersAddress)
    }
}

private struct ComputerRow: View {
    let computer: Computer
    @ScaledMetric(relativeTo: .title3) private var iconWidth = Space.section

    var body: some View {
        HStack(spacing: Space.medium) {
            Image(systemName: computer.symbol)
                .font(.title3)
                .frame(width: iconWidth)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: ReadingLine.compact) {
                Text(verbatim: computer.shownName)
                    .font(.mino.bodyMedium)
                ComputerStatusText(computer: computer)
                    .font(.mino.footnote)
            }
            Spacer()
            if computer.state == .connected {
                Circle()
                    .fill(.mino.success)
                    .frame(width: Space.small, height: Space.small)
                    .accessibilityHidden(true)
            }
        }
    }
}

struct ComputerStatusText: View {
    let computer: Computer

    var body: some View {
        switch computer.state {
        case .connected:
            Text(
                computer.working > 0
                    ? .computersWorking(Int(computer.working)) : .computersConnected
            )
            .foregroundStyle(.mino.mutedForeground)
        case .connecting:
            Text(.computersConnecting)
                .foregroundStyle(.mino.mutedForeground)
        case .offline:
            Text(.computersOffline(Age.sentence(since: computer.seenAt)))
                .foregroundStyle(.mino.mutedForeground)
        case .notOwner:
            Text(.computersNotOwner)
                .foregroundStyle(.mino.destructive)
        case .outdated:
            Text(.computersOutdated)
                .foregroundStyle(.mino.warning)
        }
    }
}

#Preview {
    NavigationStack {
        ComputersView()
    }
    .environment(HomeModel(computers: [Sample.computer]))
    .environment(AlertsModel())
}
