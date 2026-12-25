import ProjectDescription

let fontNames = ["Pretendard-Regular.otf", "Pretendard-Medium.otf", "Pretendard-SemiBold.otf"]
let fonts: ResourceFileElements = .resources(
    fontNames.map { "../../packages/ui/src/assets/fonts/\($0)" }
)

let keychainGroups: Plist.Value = ["$(AppIdentifierPrefix)ai.minocorp.mino"]

func appStoreSigning(profile: String) -> SettingsDictionary {
    [
        "CODE_SIGN_STYLE": "Manual",
        "CODE_SIGN_IDENTITY[sdk=iphoneos*]": "Apple Distribution",
        "PROVISIONING_PROFILE_SPECIFIER[sdk=iphoneos*]": .string(profile),
    ]
}

let project = Project(
    name: "Mino",
    options: .options(
        defaultKnownRegions: ["en", "ko"],
        developmentRegion: "en",
    ),
    packages: [
        .local(path: "Packages/DesignSystem"),
        .local(path: "Packages/MinoCore"),
        .local(path: "Packages/SealedAlerts"),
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
            "MARKETING_VERSION": "0.1.6",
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
                    "ITSAppUsesNonExemptEncryption": false,
                    "NSCameraUsageDescription":
                        "Scan the code mino shows on your computer, and take photos to send.",
                    "CFBundleURLTypes": [
                        [
                            "CFBundleTypeRole": "Editor",
                            "CFBundleURLName": "ai.minocorp.mino",
                            "CFBundleURLSchemes": ["mino"],
                        ]
                    ],
                    "UIAppFonts": .array(fontNames.map { .string($0) }),
                ]
            ),
            resources: fonts,
            buildableFolders: [
                "App/Sources",
                "App/Resources",
            ],
            entitlements: .dictionary([
                "aps-environment": "$(APS_ENVIRONMENT)",
                "keychain-access-groups": keychainGroups,
            ]),
            dependencies: [
                .target(name: "MinoNotifications"),
                .package(product: "DesignSystem"),
                .package(product: "MinoCore"),
                .package(product: "SealedAlerts"),
                .package(product: "TranscriptUI"),
                .package(product: "SwiftTerm"),
            ],
            settings: .settings(
                base: [
                    "ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME": "",
                    "APS_ENVIRONMENT": "development",
                ],
                release: appStoreSigning(profile: "ai.minocorp.mino App Store")
                    .merging(["APS_ENVIRONMENT": "production"]),
            ),
        ),
        .target(
            name: "MinoNotifications",
            destinations: [.iPhone],
            product: .appExtension,
            bundleId: "ai.minocorp.mino.notifications",
            deploymentTargets: .iOS("26.0"),
            infoPlist: .extendingDefault(
                with: [
                    "CFBundleDisplayName": "Mino",
                    "CFBundleShortVersionString": "$(MARKETING_VERSION)",
                    "CFBundleVersion": "$(CURRENT_PROJECT_VERSION)",
                    "NSExtension": [
                        "NSExtensionPointIdentifier": "com.apple.usernotifications.service",
                        "NSExtensionPrincipalClass": "$(PRODUCT_MODULE_NAME).NotificationService",
                    ],
                ]
            ),
            buildableFolders: ["Notifications/Sources"],
            entitlements: .dictionary(["keychain-access-groups": keychainGroups]),
            dependencies: [
                .package(product: "SealedAlerts")
            ],
            settings: .settings(
                release: appStoreSigning(profile: "ai.minocorp.mino.notifications App Store")
            ),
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
                    "UIAppFonts": .array(fontNames.map { .string($0) }),
                    "UILaunchScreen": [:],
                ]
            ),
            resources: fonts,
            buildableFolders: ["Gallery/Sources"],
            dependencies: [
                .package(product: "DesignSystem"),
                .package(product: "MinoCore"),
                .package(product: "TranscriptUI"),
            ],
        ),
        .target(
            name: "MinoTests",
            destinations: [.iPhone],
            product: .unitTests,
            bundleId: "ai.minocorp.mino.tests",
            deploymentTargets: .iOS("26.0"),
            infoPlist: .default,
            buildableFolders: ["Tests/UnitTests"],
            dependencies: [
                .target(name: "Mino")
            ],
        ),
    ],
)
