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
- `packages/client` (`@mino/client`) — the daemon RPC layer and the state it keeps in sync. Pure TypeScript, no React, no DOM.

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

## Design system

`@mino/ui` is shadcn/ui on Base UI (`base-vega` style), Tailwind v4, lucide icons. Components are copied into the repo and owned by us; `shadcn add` is only a way to fetch a starting point.

### Tokens

- Colors live in `packages/tokens` as DTCG JSON, one file per theme. `mise run tokens` writes `packages/ui/src/styles/tokens.css` and the iOS color catalog from them. Never edit the generated files.
- `globals.css` imports `tokens.css` and maps every variable to a utility through `@theme inline`. Radius and fonts stay in `globals.css`.
- Components use semantic tokens only (`bg-background`, `text-muted-foreground`, `border-border`, `bg-primary`). No hex, no Tailwind palette colors like `bg-zinc-800`, no arbitrary values like `text-[15px]`.
- Accent is purple, hue 293. Neutrals carry a trace of the same hue.
- Status colors: `destructive`, `success`, `warning`, `info`, each with a `-foreground`. Tinted fills use opacity: `bg-success/10 text-success`.
- Text tokens meet WCAG AA 4.5:1 on their surface in both themes. `primary` counts as text because links use it, so in the dark theme it is light with dark text on top. The token build checks every pair listed in `packages/tokens/src/contrast.ts` and fails when one falls short. List the pair when you add a token.
- When the system asks for more contrast, `@media (prefers-contrast: more)` swaps in values the build derives by moving lightness only, until every pair reaches 7:1.
- Radius derives from `--radius` (8px). Font is Pretendard Variable, bundled. Body is `text-sm` (14px), controls are 36px by default.

### Themes

- `system`, `light`, `dark`. `ThemeProvider` and `useTheme` from `@mino/ui/components/theme-provider` toggle `.dark` on `<html>` and persist the choice under `mino-theme`.
- Each app's `index.html` applies the stored theme in an inline script before first paint.
- The desktop window uses an overlay title bar (`titleBarStyle: "Overlay"`), so the sidebar color runs under the traffic lights in both themes.

### Components

- Import by path: `@mino/ui/components/button`. There is no barrel file.
- Compound components keep their parts in one file (`Dialog`, `DialogTrigger`, `DialogContent`). This is the one exception to one component per file.
- Variants use `cva`. Sizes are `xs`, `sm`, `default`, `lg`, plus `icon-*` for square buttons.
- Composition uses Base UI's `render` prop, not `asChild`: `<DialogTrigger render={<Button variant="outline" />}>Open</DialogTrigger>`.
- Right click goes through `ActionMenu`. One wraps the whole app, so the browser's own menu never shows outside text fields, and links and selected text can be copied anywhere. Anything with its own actions wraps itself in another `ActionMenu` and passes `groups`.
- Focus is quiet. Text fields only brighten their border (`border-foreground/30`). Everything else shows a thin ring (`ring-2 ring-ring/50`), and only for the keyboard (`focus-visible`).
- Motion is short (200ms or less) and only explains a change: something opens or closes, an icon swaps, a panel arrives. Text and lists never animate. `globals.css` turns motion off for people who ask their system to reduce it.
- `CollapsibleContent` animates its own height. Inside a `MessageScroller`, opening a fold keeps the clicked line in place instead of following the end.
- Agent marks (`AgentIcon` in `sessions`) are the one place with a brand's own color.
- Class merging uses `cn` from the `cn` package (`@mino/ui/lib/utils` re-exports it).
- Compositions specific to one screen belong in the feature that owns them, not in `@mino/ui`.

### Storybook

- Every component in `@mino/ui` has a colocated `<name>.stories.tsx` in CSF factory format (`preview.meta`, `meta.story`).
- Stories cover the default, every variant and size, disabled and invalid states, and one realistic composed example.
- Foundations (colors, typography, spacing and shape) are MDX pages in `packages/ui/src/foundations/`.
- Run `bun run storybook` in `packages/ui` (port 6106). The toolbar switches themes.
- `bun run test` in `packages/ui` renders every story in headless Chromium and runs axe on it (`a11y.test: "error"`). A story that fails accessibility fails the run. Fix the component when the defect is in the component; never disable a rule globally.

## Daemon protocol

- One protocol everywhere: JSON-RPC 2.0, one message per line, defined in Rust (`mino-proto`).
- Every machine runs its own daemon. Clients connect to it directly: on the same machine through a local socket or named pipe, from other devices over the tailnet.
- The desktop webview reaches a daemon through a line pipe in Tauri: `link_open`, `link_send`, `link_close`, with incoming lines on a channel. Adding a daemon method requires no change in the Tauri crate.
- `@mino/client` speaks JSON-RPC over a link. `HostLink` keeps one daemon connected: it reconnects with backoff, initializes again, resubscribes, and pings every 15 seconds. It has one wrapper per daemon method, and `ClientError` carries the RPC code.
- `Hosts` keeps every machine: one `HostLink` each, with its projects and sessions. It finds the others through `hosts/list` on the local daemon and remembers them while they are offline.
- State that changes on its own is a topic, not a method to poll: `daemon`, `projects`, `sessions`, `settings`, and one per open session. `subscribe` returns the current value, then sends the next ones as events.
- A session transcript arrives as one snapshot followed by small changes. `applyEvent` folds them into a `Transcript`.
- Links are pluggable (`OpenLink`): `tauriLink` today, another link for a web client later.
- Peers ignore unknown fields, notifications, and enum values, so adding any of them never breaks a client. Only a breaking change raises the protocol revision.
- The daemon opens no network port until Tailscale serving is enabled. Then it listens only on this machine's Tailscale addresses and admits only its owners.

## Types

- The source of truth for message types is Rust. `packages/client/src/protocol/generated.ts` is generated from `mino-proto` with ts-rs; never edit it by hand.
- After changing the protocol run `mise run types`. `cargo test` fails while the file is out of date.
- A new method is one `Method` in `mino-proto`, one line in its `typescript.rs`, and one wrapper on `HostLink`. `request` takes its params and output from the generated `Methods` map.

## Conventions

- TypeScript, strict, no `any`.
- Files kebab-case, components PascalCase.
- One component per file; colocate hooks and helpers next to their only consumer.
- No comments in code — names and tests carry the meaning, same as Rust.
- State: local `useState` first. State shared inside a feature lives in one plain class of `Store`s read through hooks, like `Workspace` in `sessions`. Cross-feature state goes through an app-level store, introduced when it actually spans features, not before.
- Logic that is more than wiring is a pure function in its own file with a `.test.ts` next to it. `bun run test` in `apps/desktop` runs them.
