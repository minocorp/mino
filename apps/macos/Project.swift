import ProjectDescription

let project = Project(
    name: "Mino",
    options: .options(
        defaultKnownRegions: ["en", "ko"],
        developmentRegion: "en",
    ),
    packages: [
        .local(path: "../ios/Packages/DesignSystem"),
        .local(path: "../ios/Packages/MinoCore"),
        .remote(
            url: "https://github.com/migueldeicaza/SwiftTerm",
            requirement: .exact("1.99.6"),
        ),
    ],
    settings: .settings(
        base: [
            "SWIFT_VERSION": "6.0",
            "CODE_SIGN_STYLE": "Manual",
            "CODE_SIGN_IDENTITY": "-",
            "SWIFT_APPROACHABLE_CONCURRENCY": "YES",
            "SWIFT_DEFAULT_ACTOR_ISOLATION": "MainActor",
            "STRING_CATALOG_GENERATE_SYMBOLS": "YES",
            "LOCALIZATION_PREFERS_STRING_CATALOGS": "YES",
            "SWIFT_EMIT_LOC_STRINGS": "YES",
            "ENABLE_USER_SCRIPT_SANDBOXING": "YES",
            "SWIFT_TREAT_WARNINGS_AS_ERRORS": "YES",
            "MARKETING_VERSION": "0.1",
            "CURRENT_PROJECT_VERSION": "1",
        ]
    ),
    targets: [
        .target(
            name: "Mino",
            destinations: [.mac],
            product: .app,
            bundleId: "ai.minocorp.mino",
            deploymentTargets: .macOS("26.0"),
            infoPlist: .extendingDefault(
                with: [
                    "CFBundleDisplayName": "Mino",
                    "CFBundleShortVersionString": "$(MARKETING_VERSION)",
                    "CFBundleVersion": "$(CURRENT_PROJECT_VERSION)",
                    "LSApplicationCategoryType": "public.app-category.developer-tools",
                ]
            ),
            buildableFolders: [
                "App/Sources",
                "App/Resources",
            ],
            scripts: [
                .post(
                    script: """
                        cp "$SCRIPT_INPUT_FILE_0" "$SCRIPT_OUTPUT_FILE_0"
                        """,
                    name: "Embed Daemon",
                    inputPaths: ["../../target/release/mino-daemon"],
                    outputPaths: ["$(TARGET_BUILD_DIR)/$(EXECUTABLE_FOLDER_PATH)/mino-daemon"],
                )
            ],
            dependencies: [
                .package(product: "DesignSystem"),
                .package(product: "MinoCore"),
                .package(product: "SwiftTerm"),
            ],
            settings: .settings(
                base: [
                    "ARCHS": "arm64",
                    "ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME": "",
                ]
            ),
        )
    ],
)
