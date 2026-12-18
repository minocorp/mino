// swift-tools-version: 6.4
import PackageDescription

let package = Package(
    name: "TranscriptUI",
    defaultLocalization: "en",
    platforms: [.iOS(.v26)],
    products: [
        .library(name: "TranscriptUI", targets: ["TranscriptUI"])
    ],
    dependencies: [
        .package(path: "../DesignSystem"),
        .package(path: "../MinoCore"),
    ],
    targets: [
        .target(
            name: "TranscriptUI",
            dependencies: ["DesignSystem", "MinoCore"],
            resources: [.process("Resources")],
            swiftSettings: [
                .defaultIsolation(MainActor.self),
                .enableUpcomingFeature("NonisolatedNonsendingByDefault"),
                .enableUpcomingFeature("InferIsolatedConformances"),
            ],
        )
    ],
)
