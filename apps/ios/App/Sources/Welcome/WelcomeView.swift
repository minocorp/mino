import DesignSystem
import MinoCore
import SwiftUI

struct WelcomeView: View {
    @Environment(HomeModel.self) private var home
    @State private var adding = AddComputerModel()

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.section) {
                Image(.minoLogo)
                    .resizable()
                    .scaledToFit()
                    .frame(width: Self.logoWidth)
                    .foregroundStyle(.mino.foreground)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: Space.medium) {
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
        .background(.mino.background)
        .scrollEdgeEffectStyle(.soft, for: .all)
        .safeAreaBar(edge: .bottom) {
            WelcomeActions(model: adding)
        }
        .addComputerFlows(adding, store: home.store)
    }

    private static let logoWidth: CGFloat = 64
}

private struct WelcomeStep: View {
    let number: Int
    let text: LocalizedStringResource

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: Space.medium) {
            Text(number, format: .number)
                .font(.mino.footnoteMedium)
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
                .buttonStyle(.minoPrimary)
                .accessibilityIdentifier(AccessibilityID.computersScan)
                AddressButton(title: .welcomeAddressInstead, model: model)
                    .buttonStyle(.minoSecondary)
            } else {
                AddressButton(title: .computersAddress, model: model)
                    .buttonStyle(.minoPrimary)
            }
        }
        .padding(.horizontal, Space.extraLarge)
        .padding(.bottom, Space.medium)
    }
}

private struct AddressButton: View {
    let title: LocalizedStringResource
    let model: AddComputerModel

    var body: some View {
        Button {
            model.isEnteringAddress = true
        } label: {
            Text(title)
                .frame(maxWidth: .infinity)
        }
        .accessibilityIdentifier(AccessibilityID.computersAddress)
    }
}

#Preview {
    WelcomeView()
        .environment(HomeModel())
}
