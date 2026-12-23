import ProjectDescription

let project = Project(
    name: "Mino",
    options: .options(
        defaultKnownRegions: ["en", "ko"],
        developmentRegion: "en",
    ),
    packages: [
        .local(path: "Packages/DesignSystem"),
        .local(path: "Packages/MinoCore"),
        .local(path: "Packages/TranscriptUI"),
        .remote(
            url: "https://github.com/migueldeicaza/SwiftTerm",
            requirement: .exact("1.99.6"),
        ),
    ],
    settings: .settings(
        base: [
            "SWIFT_VERSION": "6.0",
            "DEVELOPMENT_TEAM": "6M2785TSD2",
            "CODE_SIGN_STYLE": "Automatic",
            "SWIFT_APPROACHABLE_CONCURRENCY": "YES",
            "SWIFT_DEFAULT_ACTOR_ISOLATION": "MainActor",
            "STRING_CATALOG_GENERATE_SYMBOLS": "YES",
            "LOCALIZATION_PREFERS_STRING_CATALOGS": "YES",
            "SWIFT_EMIT_LOC_STRINGS": "YES",
            "ENABLE_USER_SCRIPT_SANDBOXING": "YES",
            "SWIFT_TREAT_WARNINGS_AS_ERRORS": "YES",
            "EXCLUDED_ARCHS[sdk=iphonesimulator*]": "x86_64",
            "MARKETING_VERSION": "0.1",
            "CURRENT_PROJECT_VERSION": "1",
        ]
    ),
    targets: [
        .target(
            name: "Mino",
            destinations: [.iPhone],
            product: .app,
            bundleId: "ai.minocorp.mino",
            deploymentTargets: .iOS("26.0"),
            infoPlist: .extendingDefault(
                with: [
                    "CFBundleDisplayName": "Mino",
                    "CFBundleShortVersionString": "$(MARKETING_VERSION)",
                    "CFBundleVersion": "$(CURRENT_PROJECT_VERSION)",
                    "UILaunchScreen": [:],
                    "UISupportedInterfaceOrientations": ["UIInterfaceOrientationPortrait"],
                    "CADisableMinimumFrameDurationOnPhone": true,
                    "NSCameraUsageDescription": "Scan the code mino shows on your computer.",
                ]
            ),
            buildableFolders: [
                "App/Sources",
                "App/Resources",
            ],
            dependencies: [
                .package(product: "DesignSystem"),
                .package(product: "MinoCore"),
                .package(product: "TranscriptUI"),
                .package(product: "SwiftTerm"),
            ],
            settings: .settings(base: ["ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME": ""]),
        ),
        .target(
            name: "MinoGallery",
            destinations: [.iPhone],
            product: .app,
            bundleId: "ai.minocorp.mino.gallery",
            deploymentTargets: .iOS("26.0"),
            infoPlist: .extendingDefault(
                with: [
                    "CFBundleDisplayName": "Mino Gallery",
                    "UILaunchScreen": [:],
                ]
            ),
            buildableFolders: ["Gallery/Sources"],
            dependencies: [
                .package(product: "DesignSystem"),
                .package(product: "MinoCore"),
                .package(product: "TranscriptUI"),
            ],
        ),
    ],
)
