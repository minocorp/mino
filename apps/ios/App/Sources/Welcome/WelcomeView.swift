import DesignSystem
import MinoCore
import SwiftUI

struct WelcomeView: View {
    @Environment(HomeModel.self) private var home
    @State private var adding = AddComputerModel()

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.extraLarge) {
                Image(.minoLogo)
                    .resizable()
                    .scaledToFit()
                    .frame(height: Self.logoHeight)
                    .foregroundStyle(.mino.foreground)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: Space.small) {
                    Text(.welcomeTitle)
                        .font(.mino.largeTitle)
                    Text(.welcomeBody)
                        .font(.mino.body)
                        .foregroundStyle(.mino.mutedForeground)
                }
                VStack(alignment: .leading, spacing: Space.large) {
                    WelcomeStep(number: 1, text: .welcomeStepInstall)
                    WelcomeStep(number: 2, text: .welcomeStepTailscale)
                    WelcomeStep(number: 3, text: .welcomeStepShare)
                }
            }
            .padding(Space.extraLarge)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .safeAreaInset(edge: .bottom) {
            WelcomeActions(model: adding)
        }
        .addComputerFlows(adding, store: home.store)
    }

    private static let logoHeight = Space.section + Space.small
}

private struct WelcomeStep: View {
    let number: Int
    let text: LocalizedStringResource

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: Space.medium) {
            Text(number, format: .number)
                .font(.mino.footnote.weight(.semibold))
                .frame(width: Space.extraLarge, height: Space.extraLarge)
                .background(.mino.muted, in: .circle)
            Text(text)
                .font(.mino.body)
        }
    }
}

private struct WelcomeActions: View {
    let model: AddComputerModel

    var body: some View {
        VStack(spacing: Space.medium) {
            if QRScannerView.isAvailable {
                Button {
                    model.isScanning = true
                } label: {
                    Text(.computersScan)
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.glassProminent)
                .controlSize(.large)
                .accessibilityIdentifier(AccessibilityID.computersScan)
            }
            Button {
                model.isEnteringAddress = true
            } label: {
                Text(QRScannerView.isAvailable ? .welcomeAddressInstead : .computersAddress)
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.glass)
            .controlSize(.large)
            .accessibilityIdentifier(AccessibilityID.computersAddress)
        }
        .padding(.horizontal, Space.extraLarge)
        .padding(.bottom, Space.medium)
    }
}

#Preview {
    WelcomeView()
        .environment(HomeModel())
}
