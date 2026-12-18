import DesignSystem
import MinoCore
import SwiftUI

struct RootView: View {
    @Environment(HomeModel.self) private var home
    @Environment(NavigationModel.self) private var navigation

    var body: some View {
        @Bindable var navigation = navigation
        if let failure = home.failure {
            ContentUnavailableView {
                Label(.coreFailureTitle, systemImage: "exclamationmark.triangle")
            } description: {
                Text(verbatim: failure.message)
            }
        } else if home.isLoaded, home.computers.isEmpty {
            WelcomeView()
        } else {
            NavigationStack(path: $navigation.path) {
                SessionsView()
                    .navigationDestination(for: SessionRef.self) { ref in
                        SessionView(ref: ref)
                    }
                    .navigationDestination(for: ComputersRoute.self) { _ in
                        ComputersView()
                    }
            }
        }
    }
}

#Preview {
    RootView()
        .environment(HomeModel())
        .environment(NavigationModel())
}
