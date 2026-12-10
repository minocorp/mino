# Frontend style

How we write frontend code in mino (desktop app today, web client later).

## Layers

```
app        →  features  →  packages
(shell)       (slices)     (ui, client)
```

- `apps/desktop/src/app/` — the shell: layout, view switching, app-wide providers and hooks.
- `apps/desktop/src/features/<name>/` — a vertical slice. Owns its screen, components, hooks, and copy. Talks to the daemon through `@mino/client` only.
- `packages/ui` (`@mino/ui`) — design system. Visual only: primitives, tokens, no app knowledge.
- `packages/client` (`@mino/client`) — the daemon RPC layer. Pure TypeScript, no React, no DOM.

## Import rules

- Downward only: `app → features → packages`. Never upward.
- Features never import each other. If feature A needs feature B, promote the shared piece to a package.
- A feature exposes only `index.ts`. Imports from outside go through it.
- `@mino/ui` never imports from apps or from `@mino/client`.
- `@mino/client` never imports React or anything visual.

## Promotion

Move code into `packages/` the moment a second app needs it, not before.
Today's extraction rule of thumb: visuals → `@mino/ui`, daemon calls → `@mino/client`.
When a feature itself is shared by two apps, it becomes a package with its own boundary intact.

## Daemon protocol

- One protocol everywhere: JSON-RPC 2.0 shaped NDJSON, defined in Rust (`mino-proto`).
- The desktop webview reaches it through one generic Tauri command, `rpc`, which passes the request through. Adding a daemon method requires no Rust change.
- `@mino/client` mirrors the protocol: one method wrapper per daemon method, `ClientError` carrying the RPC code.
- Transport is pluggable (`Transport` type): `tauriTransport()` today, an authenticated HTTP/WebSocket transport for the phone and remote later.
- The daemon never opens a network port by default. Remote entry points are separate, authenticated gateways.

## Types

- The source of truth for message types is Rust. `@mino/client` keeps hand-written TS types while the protocol has a handful of methods; switch to generated types (ts-rs) when it grows past roughly ten.

## Conventions

- TypeScript, strict, no `any`.
- Files kebab-case, components PascalCase.
- One component per file; colocate hooks and helpers next to their only consumer.
- No comments in code — names and tests carry the meaning, same as Rust.
- State: local `useState` first. Cross-feature state goes through an app-level store, introduced when it actually spans features, not before.
