# mino

- Default language is English: identifiers, strings, errors, logs, tests, commits.
- Rust code follows docs/style/rust.md. Read it before writing Rust. No comments in code.
- Swift code follows docs/style/swift.md. Read it before writing Swift.
- Colors live in packages/tokens/tokens/*.json. Edit them there and run `mise run tokens`. Never edit the generated Colors.xcassets, MinoColors.swift, or tokens.css.
- The iOS app reaches Rust through crates/mino-mobile. Run `mise run apple:core` after Rust changes and gate iOS work with `mise run check:ios`.
- The design system lives in packages/ui: shadcn components on Base UI, viewed with `mise run ui:dev`. Add or update a component with `bunx shadcn@latest add <name>` in packages/ui and leave its source as generated. Mino's look comes from src/styles, not from edits to components. Gate it with `mise run check:ui`.
- The Electron desktop app lives in apps/desktop and shares packages/{proto,client,state,tokens}. Gate desktop work with `mise run check:desktop`.
- The desktop renderer (apps/desktop/src/renderer) follows Feature-Sliced Design: app, pages, widgets, features, entities, shared. A slice imports only from lower layers and only through the other slice's index.ts; layers.test.ts checks this. UI that only the desktop needs goes in shared/ui, not packages/ui.
- The push server lives in apps/push, a Cloudflare Worker that passes sealed iPhone alerts from the daemon to Apple. Gate it with `mise run check:push`.
- The website lives in apps/site and takes its colors from packages/tokens. Its demo must match what the apps do. Gate site work with `mise run check:site`.
- Gate before finishing: `cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`.
- Use `MINO_HOME=$(mktemp -d)` when running the daemon locally so real user data is untouched.
