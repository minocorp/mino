import MinoCore
import SwiftUI

struct AlertsFollower: ViewModifier {
    @Environment(AlertsModel.self) private var alerts
    @Environment(HomeModel.self) private var home
    @Environment(NavigationModel.self) private var navigation

    func body(content: Content) -> some View {
        content
            .task {
                alerts.register()
            }
            .task(id: plan) {
                await alerts.carryOut(plan, store: home.store)
            }
            .task(id: home.seen) {
                do {
                    try await Task.sleep(for: Self.timeToSettle)
                } catch {
                    return
                }
                await alerts.clear(home.seen)
            }
            .onChange(of: alerts.tapped, initial: true) { _, tapped in
                guard let tapped else { return }
                navigation.open(tapped)
                alerts.tapped = nil
            }
    }

    private var plan: AlertsPlan {
        alerts.plan(for: home.computers)
    }

    private static let timeToSettle = Duration.seconds(1)
}
