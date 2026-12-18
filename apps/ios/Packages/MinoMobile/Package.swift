// swift-tools-version: 6.4
import PackageDescription

let package = Package(
    name: "MinoMobile",
    platforms: [.iOS(.v26)],
    products: [
        .library(name: "MinoMobile", targets: ["MinoMobile"])
    ],
    targets: [
        .binaryTarget(name: "MinoMobileFFI", path: "MinoMobileFFI.xcframework"),
        .target(
            name: "MinoMobile",
            dependencies: ["MinoMobileFFI"],
            swiftSettings: [
                .enableUpcomingFeature("NonisolatedNonsendingByDefault"),
                .enableUpcomingFeature("InferIsolatedConformances"),
            ],
        ),
    ],
)
