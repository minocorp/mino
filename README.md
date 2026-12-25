# mino

## Build

Install [mise](https://mise.jdx.dev), then:

```sh
mise install
bun install
cargo build --release -p mino
```

## Usage

```sh
mino                    # open the TUI, starting the daemon if needed
mino status
mino stop
mino daemon install     # start the daemon at login
mino tailscale enable   # let your other devices on the tailnet connect
mino hosts              # list your machines running mino
mino --host mac         # open the TUI of another machine by its Tailscale name or IP
```

## Development

```sh
mise run check                                   # Rust, proto, tokens, UI, desktop, push, and site checks
MINO_HOME=$(mktemp -d) cargo run -p mino -- daemon run
mise run desktop:dev                             # start the Electron desktop app
mise run check:desktop:e2e                       # run real Electron + daemon Playwright E2E tests
mise run ios:generate                            # then open apps/ios/Mino.xcworkspace
```

## Release the iOS app

1. In a pull request, raise `MARKETING_VERSION` in `apps/ios/Project.swift`.
2. Once it is merged, tag `main` with that version and push the tag:

   ```sh
   git tag -a ios-v0.1.0 -m "Mino for iOS 0.1.0" && git push origin ios-v0.1.0
   ```

The `testflight` workflow then archives the app, signs it, and uploads it to TestFlight. Each upload gets a build number from the time. Running the workflow by hand from `main` uploads a build of `main`. Submitting a build for App Store review happens in App Store Connect.

Its secrets live in the repository's `release` environment:

- `APPLE_API_KEY`, `APPLE_API_KEY_ID`, and `APPLE_API_ISSUER`: an App Store Connect key with Developer access.
- `IOS_DISTRIBUTION_CERTIFICATE` and `IOS_DISTRIBUTION_CERTIFICATE_PASSWORD`: the Apple Distribution certificate as a base64 `.p12`.
- `IOS_PROVISIONING_PROFILE`: the base64 App Store profile named `ai.minocorp.mino App Store`, which Release builds sign with.
- `IOS_NOTIFICATIONS_PROVISIONING_PROFILE`: the base64 App Store profile named `ai.minocorp.mino.notifications App Store`, which Release builds sign the notification service extension with.

The certificate and the profiles expire on 2027-12-20; renew them together.

## License

Licensed under either of [Apache License, Version 2.0](LICENSE-APACHE) or [MIT license](LICENSE-MIT) at your option.

Unless you explicitly state otherwise, any contribution intentionally submitted for inclusion in this work by you, as defined in the Apache-2.0 license, shall be dual licensed as above, without any additional terms or conditions.
