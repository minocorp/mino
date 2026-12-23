import DesignSystem
import SwiftUI

struct AlertsSection: View {
    @Environment(AlertsModel.self) private var alerts

    var body: some View {
        Section {
            Toggle(isOn: isNeededOn) {
                Text(.alertsNeeded)
            }
            .accessibilityIdentifier(AccessibilityID.alertsNeeded)
            Toggle(isOn: isFinishedOn) {
                Text(.alertsFinished)
            }
            .accessibilityIdentifier(AccessibilityID.alertsFinished)
        } header: {
            Text(.alertsTitle)
                .font(.mino.footnoteMedium)
        } footer: {
            Text(alerts.isDenied ? .alertsDenied : .alertsFootnote)
                .font(.mino.footnote)
        }
        .tint(.mino.signalFill)
    }

    private var isNeededOn: Binding<Bool> {
        Binding {
            alerts.isNeededOn
        } set: { isOn in
            Task {
                await alerts.setNeeded(isOn)
            }
        }
    }

    private var isFinishedOn: Binding<Bool> {
        Binding {
            alerts.isFinishedOn
        } set: { isOn in
            Task {
                await alerts.setFinished(isOn)
            }
        }
    }
}

#Preview {
    List {
        AlertsSection()
    }
    .environment(AlertsModel())
}
