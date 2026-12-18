import DesignSystem
import MinoCore
import SwiftUI

struct ComputersView: View {
    @Environment(HomeModel.self) private var home
    @State private var adding = AddComputerModel()

    var body: some View {
        List {
            Section {
                ForEach(home.computers) { computer in
                    ComputerRow(computer: computer)
                        .deleteDisabled(computer.isLocal)
                }
                .onDelete { offsets in
                    for offset in offsets {
                        home.store?.removeComputer(home.computers[offset].computerID)
                    }
                }
            } header: {
                Text(.computersYours)
            }
            Section {
                AddComputerButtons(model: adding)
            } header: {
                Text(.computersAdd)
            } footer: {
                Text(.computersFootnote)
            }
        }
        .navigationTitle(Text(.computersTitle))
        .addComputerFlows(adding, store: home.store)
    }
}

struct AddComputerButtons: View {
    let model: AddComputerModel

    var body: some View {
        if QRScannerView.isAvailable {
            Button {
                model.isScanning = true
            } label: {
                Label(.computersScan, systemImage: "qrcode.viewfinder")
            }
            .accessibilityIdentifier(AccessibilityID.computersScan)
        }
        Button {
            model.isEnteringAddress = true
        } label: {
            Label(.computersAddress, systemImage: "keyboard")
        }
        .accessibilityIdentifier(AccessibilityID.computersAddress)
    }
}

private struct ComputerRow: View {
    let computer: Computer

    var body: some View {
        HStack(spacing: Space.medium) {
            Image(systemName: symbol)
                .font(.mino.title)
                .foregroundStyle(.mino.primary)
                .frame(width: TouchTarget.minimum, height: TouchTarget.minimum)
                .background(.mino.muted, in: .rect(cornerRadius: Radius.large))
            VStack(alignment: .leading, spacing: Space.extraSmall / 2) {
                Text(verbatim: computer.shownName)
                    .font(.mino.body)
                ComputerStatus(computer: computer)
            }
        }
    }

    private var symbol: String {
        Self.symbols[computer.os?.lowercased() ?? ""] ?? "desktopcomputer"
    }

    private static let symbols = [
        "macos": "laptopcomputer",
        "windows": "pc",
        "linux": "server.rack",
    ]
}

private struct ComputerStatus: View {
    let computer: Computer

    var body: some View {
        HStack(spacing: Space.small) {
            switch computer.state {
            case .connected:
                Circle()
                    .fill(.mino.success)
                    .frame(width: Space.small, height: Space.small)
                Text(
                    computer.working > 0
                        ? .computersWorking(Int(computer.working)) : .computersConnected
                )
            case .connecting:
                ProgressView()
                    .controlSize(.mini)
                Text(.computersConnecting)
            case .offline:
                Circle()
                    .strokeBorder(.mino.mutedForeground)
                    .frame(width: Space.small, height: Space.small)
                Text(.computersOffline(lastSeen))
            case .notOwner:
                Text(.computersNotOwner)
                    .foregroundStyle(.mino.destructive)
            case .outdated:
                Text(.computersOutdated)
                    .foregroundStyle(.mino.warning)
            }
        }
        .font(.mino.footnote)
        .foregroundStyle(.mino.mutedForeground)
    }

    private var lastSeen: String {
        String(localized: Age.resource(since: Date(milliseconds: computer.seenAtMs), now: .now))
    }
}

#Preview {
    NavigationStack {
        ComputersView()
    }
    .environment(HomeModel(computers: [Sample.computer]))
}
