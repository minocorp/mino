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
```

## Development

```sh
mise run check                                   # everything CI runs
mise run types                                   # regenerate the TypeScript protocol types
MINO_HOME=$(mktemp -d) cargo run -p mino -- daemon run
cd apps/desktop && bun run tauri:dev
cd packages/ui && bun run storybook
```

On Linux the desktop app needs the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

## License

Licensed under either of [Apache License, Version 2.0](LICENSE-APACHE) or [MIT license](LICENSE-MIT) at your option.

Unless you explicitly state otherwise, any contribution intentionally submitted for inclusion in this work by you, as defined in the Apache-2.0 license, shall be dual licensed as above, without any additional terms or conditions.
