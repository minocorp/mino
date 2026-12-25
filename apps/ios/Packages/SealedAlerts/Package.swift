// swift-tools-version: 6.4
import PackageDescription

let package = Package(
    name: "SealedAlerts",
    platforms: [.iOS(.v26), .macOS(.v26)],
    products: [
        .library(name: "SealedAlerts", targets: ["SealedAlerts"])
    ],
    targets: [
        .target(
            name: "SealedAlerts",
            swiftSettings: [
                .enableUpcomingFeature("NonisolatedNonsendingByDefault"),
                .enableUpcomingFeature("InferIsolatedConformances"),
            ],
        ),
        .testTarget(
            name: "SealedAlertsTests",
            dependencies: ["SealedAlerts"],
            swiftSettings: [
                .enableUpcomingFeature("NonisolatedNonsendingByDefault"),
                .enableUpcomingFeature("InferIsolatedConformances"),
            ],
        ),
    ],
)
