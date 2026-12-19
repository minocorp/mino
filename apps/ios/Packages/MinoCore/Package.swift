// swift-tools-version: 6.4
import PackageDescription

let package = Package(
    name: "MinoCore",
    platforms: [.iOS(.v26), .macOS(.v26)],
    products: [
        .library(name: "MinoCore", targets: ["MinoCore"])
    ],
    targets: [
        .binaryTarget(name: "MinoCoreFFI", path: "MinoCoreFFI.xcframework"),
        .target(
            name: "MinoCore",
            dependencies: ["MinoCoreFFI"],
            swiftSettings: [
                .enableUpcomingFeature("NonisolatedNonsendingByDefault"),
                .enableUpcomingFeature("InferIsolatedConformances"),
            ],
        ),
    ],
)
