# mino

- Default language is English: identifiers, strings, errors, logs, tests, commits.
- Rust code follows docs/style/rust.md. Read it before writing Rust. No comments in code.
- Gate before finishing: `cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`.
- Use `MINO_HOME=$(mktemp -d)` when running the daemon locally so real user data is untouched.
- Product: docs/PRODUCT.md. Daemon, install, protocol: docs/DAEMON.md.
