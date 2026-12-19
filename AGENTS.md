# mino

- Default language is English: identifiers, strings, errors, logs, tests, commits.
- Rust code follows docs/style/rust.md. Read it before writing Rust. No comments in code.
- Frontend code follows docs/style/frontend.md. Read it before writing TypeScript or React.
- Swift code follows docs/style/swift.md. Read it before writing Swift.
- Colors live in packages/tokens/tokens/*.json. Edit them there and run `mise run tokens`. Never edit the generated tokens.css or Colors.xcassets.
- The iOS and macOS apps reach Rust through crates/mino-mobile. Run `mise run apple:core` after Rust changes. Gate iOS work with `mise run check:ios` and macOS work with `mise run check:macos`.
- Gate before finishing: `cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`.
- Use `MINO_HOME=$(mktemp -d)` when running the daemon locally so real user data is untouched.
