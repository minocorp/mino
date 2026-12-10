# Rust style

How we write Rust in mino.
Tools enforce what they can (`rustfmt.toml`, `clippy.toml`, `[workspace.lints]`).
This page covers the rest.

## Principles

1. **Code explains itself.** No comments. Names, types, and tests carry the meaning.
2. **Boring and explicit.** Plain `match`, early returns, concrete types. Cleverness is a cost.
3. **Small surface.** Few crates, few dependencies, few public items.
4. **English everywhere.** Identifiers, strings, errors, logs, tests, commits. American spelling.

## Gate

Every change passes:

```sh
cargo fmt --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
```

Lints live in the root `Cargo.toml` under `[workspace.lints]`.
Every crate opts in with `[lints] workspace = true`.
To silence a lint locally, use `#[expect(lint, reason = "...")]`. Never `#[allow]`.

## No comments

No `//`, `///`, or `//!` in code.

When you feel the need for a comment, do one of these instead:

| Instead of a comment about | Do this |
|---|---|
| what a block does | extract a function whose name says it |
| what a value means | a named `const` or a newtype |
| why a value is what it is | name it so the reason shows: `SUN_PATH_MAX`, not `104` |
| why a lint is off | `#[expect(lint, reason = "...")]` |
| why an `expect` cannot fail | the `expect("...")` message |
| how something behaves | a test whose name states the behavior |
| design, trade-offs, history | `docs/` and commit messages |
| unfinished work | a line in the relevant `docs/` page, not a `TODO` |

## Workspace

- Flat: every crate is `crates/<name>/`, and the directory name equals the crate name.
- The root `Cargo.toml` is a virtual manifest. No `src/` at the root.
- Internal crates are `version = "0.0.0"` and are never published.
- Every dependency is declared once in `[workspace.dependencies]`. Crates use `foo.workspace = true`.
- Keep `src/lib.rs` or `src/main.rs` even for one-file crates.
- One module per file: `foo.rs`, never `foo/mod.rs`.

## Dependencies

- Prefer std. For example, `File::try_lock` instead of a locking crate.
- Every new dependency must earn its place: what it does for users, and what it pulls in (read `Cargo.lock`).
- Turn off default features you do not use.
- No `unsafe` in our code (`unsafe_code` is denied). Use safe wrappers such as `rustix`.

## File layout

Order inside a file, top to bottom:

1. `mod` declarations
2. `use` imports
3. `const`s
4. public types, then their `impl`s
5. public functions
6. private types and functions, callers above callees
7. `#[cfg(test)] mod tests`

A reader should get the whole story from the top of the file and dive down only when needed.

## Imports

Group them in this order, with one blank line between groups. rustfmt sorts within each group.

```rust
use std::io;
use std::path::PathBuf;

use anyhow::{Context, Result};
use tokio::io::AsyncWriteExt;

use mino_proto::{Call, Request};

use crate::paths::Paths;
```

- std, then external crates, then workspace crates (`mino_*`), then `crate::`.
- Use `crate::`, not `super::`, except `use super::*` inside `mod tests`.
- No glob imports, except a library's `prelude::*` and `super::*` in tests.
- To implement a trait, import its module: `impl fmt::Display`, not `impl Display`.

## Naming

- Follow RFC 430 casing.
- Use whole words. Only these abbreviations are allowed: `id`, `ctx`, `cmd`, `conn`, `dir`, `err`, `fs`, `io`, `pid`, `uid`, `tx`, `rx`.
- No filler words: `Manager`, `Service`, `Handler`, `Helper`, `Util`, `Data`, `Info`. Name the thing by what it is.
- Don't repeat the module: `proto::Request`, not `proto::ProtoRequest`.
- Booleans read as predicates: `is_running`, `has_clients`.
- Getters take the field name (`fn socket(&self)`) with no `get_` prefix.
- Conversions follow `as_` (cheap borrow), `to_` (expensive), `into_` (consumes).
- Put the unit last if a plain number must carry one: `uptime_secs`. Prefer `Duration` and `Instant`.
- Name a local after its type when there is only one: `let paths = Paths::resolve()?`.

## Types

- Encode preconditions in types. Take `Client`, not `Option<Client>`, and let the caller handle `None`.
- No `bool` arguments. Use an enum or two functions.
- Return an enum instead of a tuple whose meaning is positional: `Next::Stop`, not `(response, true)`.
- Take the most general borrow: `&str`, `&[T]`, `&Path`.
- Make a field public if any value is valid. Otherwise keep it private, check it in the constructor, and add a getter. No setters.
- Every type derives `Debug`.
- Implement `Default` instead of a zero-argument `new`.

## Functions

- A function fits on one screen. Split once it passes about 50 lines.
- Extract a function when its name replaces a comment. Otherwise, inline single-use helpers.
- Push `if`s up, push `for`s down: branching lives in the caller, and leaves stay simple.
- Return early. Use `let ... else` to bail out, and `match` when both arms do real work.
- Write free functions for work that does not need `self`. Associated functions are for constructors.

## Errors

- Binaries return `anyhow::Result` and add `.context(...)` at each I/O boundary.
- Libraries define their own error type and implement `fmt::Display` and `std::error::Error` by hand.
- Messages are lowercase with no trailing period and describe what failed: `"failed to open lock file"`.
- Raise errors with `bail!` or `return Err(...)`.
- No `unwrap()` outside tests. Use `expect("...")` only when failure is impossible, and let the message say why.
- Never panic on external input such as socket messages, files, or arguments.

## Platform code

- Put `#[cfg]` on whole functions or modules, not on lines inside a function body.
- Give each platform its own function with the same signature, so callers stay `cfg`-free.

```rust
#[cfg(unix)]
fn socket_name(&self) -> io::Result<Name<'static>> { ... }

#[cfg(windows)]
fn socket_name(&self) -> io::Result<Name<'static>> { ... }
```

## Async

- Tokio, multi-threaded runtime.
- Never block inside async code. Use `tokio::fs` or `spawn_blocking` for slow sync work.
- A spawned task owns its data (`Arc`, moved values) and logs its own errors.

## Output

- stdout is for results the user asked for. stderr is for diagnostics and logs.
- User-facing text is lowercase, short, and states facts: `daemon is running`, `daemon stopped`.

## Tests

- Unit tests go in `mod tests` at the bottom of the file they test.
- Name tests as behavior sentences: `request_without_params_parses`.
- No `#[should_panic]`. Assert on the `Err` or `None` instead.
- No `#[ignore]`. If something is broken, assert today's behavior and note it in `docs/`.
- `unwrap()` is fine in tests.

## Small things

- `Vec::new()`, not `vec![]`, for empty vectors.
- Write empty match arms as `=> {}`.
- Prefer a type annotation on the binding over a turbofish: `let status: Status = client.call(...)`.
- In range checks, put the smaller value on the left: `low <= x && x < high`.

## Sources

- [rust-analyzer style](https://github.com/rust-lang/rust-analyzer/blob/master/docs/book/src/contributing/style.md): push ifs up, early returns, import groups, no setters, error messages
- [Microsoft Rust guidelines](https://microsoft.github.io/rust-guidelines/guidelines/universal/index.html): `#[expect]` with reason, no weasel words, short names, regular functions
- [Rust API Guidelines](https://rust-lang.github.io/api-guidelines/checklist.html): naming conventions, `Debug` everywhere, no bool or Option arguments
- [matklad, Large Rust workspaces](https://matklad.github.io/2021/08/22/large-rust-workspaces.html): flat `crates/`, virtual manifest, `0.0.0`
- [matklad, Fast Rust builds](https://matklad.github.io/2021/09/04/fast-rust-builds.html): few dependencies, wide crate graph
- [TigerStyle](https://github.com/tigerbeetle/tigerbeetle/blob/main/docs/TIGER_STYLE.md): function size limit, positive conditions, handle every error, strict warnings from day one
