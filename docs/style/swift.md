# Swift Style Guide

Rules for the mino Apple apps in `apps/ios` and `apps/macos`. Swift 6 language mode, Xcode 27,
iOS 26+ and macOS 26+.

Based on the Swift API Design Guidelines, the Google Swift Style Guide and the Airbnb Swift Style
Guide. Where they disagree, this guide picks one and gives the reason in a line marked **Why**.

## 0. Using this guide

Every rule ends with the tool that enforces it.

| Tag | Enforced by |
| --- | --- |
| `[fmt]` | `swift format lint --strict`, config `.swift-format` |
| `[lint]` | `swiftlint lint --strict`, config `.swiftlint.yml` |
| `[review]` | Review only. No tool checks it. |

Run from `apps/ios` or `apps/macos`:

```sh
swift format format --in-place --parallel $(git ls-files -co --exclude-standard '*.swift')
mise run check:ios
mise run check:macos
```

`check:ios` runs both linters and builds both iOS apps. `check:macos` does the same for the Mac app. Generated code is ignored by git and by the
linters.

- A change is done when all lint commands report nothing. `[lint]`
- Never disable a rule inline. Change the config in a separate commit. `[review]`
- Names in parentheses are SwiftLint rule identifiers or custom rule names.

## 1. Source files

- Name a file after its primary type: `SessionRow.swift`. `[review]`
- Name conformance files `Type+Protocol.swift` and extension files `Type+Topic.swift`. `[review]`
- Never create `Utils.swift`, `Helpers.swift`, `Extensions.swift` or `Constants.swift`. `[review]`
- Declare one primary type per file. Private helpers and nested types may share it. `[review]`
- Group folders by feature: `App/Sources/Inbox/`, not `App/Sources/Views/`. `[review]`
- Encode UTF-8 with a final newline, ASCII spaces only, no tabs, ASCII identifiers. `[fmt]`
- Import only the modules the file uses. Never rely on transitive imports. `[lint]`
  (`unused_import`, analyzer)
- Order members: nested types and enum cases, stored properties, initializers, computed properties
  (`body` first in views), methods, then private static constants. `[review]`
- Sort imports in one block, `@testable` last. `[fmt]`

**Why** (extensions, not `// MARK:`): Google and Airbnb group members with MARK. Comments are
forbidden here, so files and extensions carry the structure.

## 2. Formatting

`swift-format` owns layout. Do not hand-format against it.

- Indent 4 spaces. Limit lines to 100 columns. Use K&R braces. `[fmt]`
- Write one statement and one declaration per line. No semicolons. `[fmt]`
- Allow one blank line at most, and none after `{` or before `}`. `[fmt]`
- Fit a call or declaration on one line, or put one argument per line. `[fmt]`
- Put a trailing comma after the last element of every multi-line list. `[fmt]`
- Break a method chain at every `.` when it does not fit on one line. `[fmt]`
- Use shorthand types (`[Int]`, `Int?`), `[]` for empty collections, and `Void`, never `()`. `[fmt]`
- Omit `return` in single-expression bodies. `[fmt]`
- Group long numeric literals: `1_000_000`. `[fmt]`
- Never write `Type.init(...)`. Write `Type(...)`. `[lint]` (`explicit_init`)
- Order modifiers as `private final class`, `nonisolated static func`. `[lint]` (`modifier_order`)
- Put property attributes on the declaration line (`@State private var`). Put type and function
  attributes on their own line, except `@Test`. `[review]`

**Why** (4 spaces): Google, Airbnb and swift-format default to 2. Xcode and Apple code use 4, and
the owner chose it.

## 3. Naming

Follow the Swift API Design Guidelines. These are the rules that matter most.

- Use `UpperCamelCase` for types and protocols and `lowerCamelCase` for the rest. `[fmt]`
- Never use leading underscores, `k` or `g` prefixes, or SCREAMING_CASE. `[fmt]`
- Write acronyms in one case: `sessionID`, `parseURL`, `urlString`. `[review]`
- Avoid abbreviations except `ID`, `URL`, `min`, `max` and the like. `[review]`
- Name by role, not by type: `idleTimeout`, not `timeout` or `t`. `[review]`
- Name side-effect-free members as nouns and mutating ones as verbs: `sorted()`, `sort()`.
  `[review]`
- Name Booleans as assertions: `isEmpty`, `hasUnreadTurn`, `canSend`. `[review]`
- Name protocols as nouns, or `-able`, `-ible`, `-ing` for capabilities. `[review]`
- Never use the type suffixes `Manager`, `Helper`, `Util`, `Utils`, `Utility`, `Impl`,
  `ViewModel`, `Handler`, `Wrapper`. `[lint]` (`banned_type_suffix`)
- Name by layer: `SessionListModel` for an `@Observable` model, `SessionStore` for a `MinoCore`
  type that wraps the core, `PromptError` for an error. `[review]`
- Do not repeat the type in a static member: `Color.accent`, not `Color.accentColor`. `[fmt]`
- Keep identifiers between 2 and 40 characters. `[lint]` (`identifier_name`)

**Why** (API Design Guidelines first): Google adopts them in full and Airbnb says it must not
contradict them. This guide does the same.

## 4. Comments

There are no comments. Names, types and tests carry the intent.

- Never write a comment of any kind: line, block, doc, `MARK`, `TODO`, or commented-out code.
  `[review]`
- When code needs explaining, rename, extract a function or type, or add a test that shows the
  behavior. `[review]`
- Track unfinished work in the issue tracker, not in the code. `[review]`

Bad:

```swift
// MARK: - Helpers

/// Returns the total.
func total() -> Int {
    // loop over turns
    turns.reduce(0) { $0 + $1.toolCalls.count }
}
```

Good:

```swift
func toolCallCount() -> Int {
    turns.reduce(0) { $0 + $1.toolCalls.count }
}
```

**Why** (no comments at all): Google and Airbnb allow explanatory comments and require docs on
public API. This is an app, not a library, and the owner wants code that reads without them.
Comments also drift from the code they describe; names and tests are checked by the compiler.

## 5. Types and access control

- Default to `struct`. Use `enum` for closed sets and namespaces. Use `final class` only for
  `@Observable` models and reference identity. `[review]`
- Mark every class `final`. `[review]`
- Put one enum case per line. Mark an enum `indirect`, not each case. `[fmt]`
- Wrap IDs in their own types: `SessionID`, not a bare `String` or `UUID`. `[review]`
- Put units in the type or the name: `Measurement<UnitInformationStorage>`, `Duration`,
  `sizeBytes`.
  `[review]`
- Omit `internal`. Use the strictest level that compiles. `[review]`
- Use `private`, never `fileprivate`. `[lint]` (`strict_fileprivate`)
- Never put an access modifier on an extension. Mark its members. `[fmt]`
- Never give a member a higher access level than its type. `[lint]` (`lower_acl_than_parent`)
- In packages, mark the API `public` explicitly. `[review]`
- Do not add a protocol with one implementation for testing. Inject closures, or the real type
  with an in-memory dependency. `[review]`
- Never conform external types to external protocols. `[fmt]` (`AvoidRetroactiveConformances`)
- Define no custom operators. `[review]`
- Limit functions to 40 lines, 5 parameters, complexity 10, nesting 2. `[lint]`
  (`function_body_length`, `function_parameter_count`, `cyclomatic_complexity`, `nesting`)
- Limit types to 250 lines and files to 300. `[lint]` (`type_body_length`, `file_length`)
- Name every magic number except 0 and 1. `[review]`

**Why** (`final`, no `fileprivate`): Airbnb defaults to `final` and strict access. Google allows
default access. A smaller visible surface is easier for agents to reason about.

## 6. Optionals and errors

Optionals:

- Never force-unwrap. `[lint]` (`force_unwrapping`)
- Never force-cast. Use `as?`. `[lint]` (`force_cast`)
- Never write `try!`. `[lint]` (`force_try`)
- Never declare implicitly unwrapped optionals. `[lint]` (`implicitly_unwrapped_optional`)
- Unwrap with `guard let` or `if let name`, using the shorthand. `[lint]`
  (`shorthand_optional_binding`)
- Never use `Bool?` or optional collections. `[lint]` (`discouraged_optional_boolean`,
  `discouraged_optional_collection`)
- Never name an enum case `none`. `[lint]` (`discouraged_none_name`)
- In tests, unwrap with `try #require(value)`. `[review]`

Errors:

- Use typed `throws(SomeError)` when a function has one closed error domain. This is the default
  in `MinoCore`. `[review]`
- Use untyped `throws` where a function wraps another framework. `[review]`
- Define errors as `enum XError: Error, Sendable`, one case per recoverable condition.
  `[review]`
- Use `try?` only when the caller needs no detail. Never on a call that sends to the daemon.
  `[review]`
- Never write an empty `catch`. Wrap the narrowest call in `do`. `[review]`
- Map errors to user-facing state in the model (`var failure: Failure?`), not in the view.
  `[review]`
- Use `precondition` and `fatalError` only for programmer errors, and give `fatalError` a
  message. `[lint]` (`fatal_error_message`)
- Handle errors thrown inside `Task {}`. `[lint]` (`unhandled_throwing_task`)

**Why** (no force unwrap): Google allows it with an explanatory comment. Comments are forbidden
here, so the unwrap is too.

Good:

```swift
nonisolated enum PromptError: Error, Sendable {
    case empty
    case tooLong
}

nonisolated func makePrompt(_ text: String) throws(PromptError) -> Prompt {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty else { throw .empty }
    guard trimmed.count <= Prompt.maximumLength else { throw .tooLong }
    return Prompt(text: trimmed)
}
```

## 7. Control flow

- Exit early with `guard`. Keep the happy path at the left margin. `[fmt]` (`UseEarlyExits`)
- Use `if` and `switch` expressions for single-value results. Allow one level of ternary.
  `[review]`
- Switch exhaustively. Never write `default` over your own enums. Use `@unknown default` only for
  external non-frozen enums. `[lint]` (`no_switch_default`)
- Merge cases with the same body. Never write a case that only falls through. `[fmt]`
- Put `let` on each binding: `case .text(let id, let markdown)`. `[fmt]`
- Write `for x in xs where condition`, not an `if` that fills the body. `[fmt]`
- Write `for` loops, not `forEach`. `[fmt]`
- Separate conditions with commas, not `&&`. `[review]`
- Prefer `isEmpty`, `contains(where:)`, `first(where:)`, `last(where:)`, `min()`, `max()`,
  `toggle()` and `reduce(into:)` to their long forms. `[lint]` (`empty_count`,
  `contains_over_filter_is_empty`, `contains_over_first_not_nil`, `first_where`, `last_where`,
  `sorted_first_last`, `toggle_bool`, `reduce_into`)

Good:

```swift
func send(_ draft: Draft?) {
    guard let draft, draft.isReady, !draft.text.isEmpty else { return }
    for attachment in draft.attachments where attachment.isPending {
        upload(attachment)
    }
}
```

## 8. Closures

- Use trailing syntax for a single final closure, with no `()`. `[fmt]` `[lint]`
  (`trailing_closure`)
- Label every closure when a call takes several, and use no trailing syntax. `[fmt]`
- In `if`, `guard` and `while` conditions, pass the closure in parentheses with its label.
  `[review]`
- Capture `[weak self]` only in escaping closures that outlive the object. Never use `unowned`.
  `[lint]` (`unowned_variable_capture`)
- Replace completion handlers with `async` functions. `[review]`
- Declare delegate protocols `AnyObject` and hold the delegate `weak`. Prefer closures or
  `AsyncSequence`. `[lint]` (`class_delegate_protocol`, `weak_delegate`)

## 9. Concurrency

The apps set `SWIFT_DEFAULT_ACTOR_ISOLATION = MainActor` and `SWIFT_APPROACHABLE_CONCURRENCY = YES`
in Tuist. `DesignSystem` sets the same default isolation. `MinoCore` sets none. Both packages
enable `NonisolatedNonsendingByDefault` and `InferIsolatedConformances`, which is what Approachable
Concurrency turns on. Everything uses the Swift 6 language mode.

- Never write `@MainActor` in the apps or `DesignSystem`, where it is the default, or in
  `MinoCore`. `[review]`
- Mark an app type `nonisolated` when it holds pure data or runs off the main actor: value types
  that cross into `MinoCore` or arrive from a core callback. `[review]`
- Make every type that crosses isolation domains `Sendable`. Prefer value types. `[review]`
- Never write `@unchecked Sendable`, `nonisolated(unsafe)` or `@preconcurrency`. `[lint]`
  (`no_unchecked_sendable`)
- Use `async`/`await`, `AsyncSequence`, task groups and `async let`. Never use Dispatch,
  completion handlers or Combine. `[lint]` (`no_gcd`, `no_combine`)
- Mark an `async` function `@concurrent` when it must leave the main actor for CPU-heavy work.
  Do not use it for work that only awaits. `[review]`
- Never write `nonisolated(nonsending)`. It is the default everywhere. `[review]`
- Never use `Task.detached` or `Task.sleep(nanoseconds:)`. Use `Task {}`, `@concurrent`, or
  `Task.sleep(for:)`. `[lint]` (`no_task_detached`)
- Start work in a view with `.task` or `.task(id:)`, not `onAppear { Task { } }`. `[review]`
- Use an `actor` only for mutable state shared across domains. Prefer a `Sendable` struct
  around a core object. Objects from the core are already safe to share. `[review]`
- Inject time and randomness (`Clock`, `() -> Date`). Never call `Date()` in `MinoCore`.
  `[review]`

**Why** (`nonisolated` on data types): under default MainActor isolation, an unmarked struct and
its conformances are main-actor isolated, so a core callback on another thread cannot build it.

Good:

```swift
nonisolated struct SessionSummary: Sendable, Identifiable {
    let id: SessionID
    let title: String
    let updatedAt: Date
}
```

## 10. SwiftUI and Observation

- Use `@Observable`. Never use `ObservableObject`, `@Published`, `@StateObject`,
  `@ObservedObject`, `@EnvironmentObject` or `.environmentObject`. `[lint]`
  (`no_observable_object`)
- Declare models as `@Observable final class XModel`. `[lint]` (`banned_type_suffix`)
- Own a model with `@State private var model = XModel()` and keep its initializer free of work.
  `[review]`
- Receive a model as a plain `let` or `var`. Use `@Bindable` only when a `$` binding is needed.
  `[review]`
- Share app-wide models with `.environment(model)` and `@Environment(XModel.self)`. `[review]`
- Mark model properties that views do not observe `@ObservationIgnored`. `[review]`
- Keep `body` under 40 lines. Extract a `private struct` subview. Do not write helper methods
  that return `some View`. `[review]`
- Give `ForEach` and `List` stable `Identifiable` IDs. Never use an index or `\.self` on
  non-primitive data. `[review]`
- Give every control an accessibility label from the String Catalog and an `AccessibilityID`
  identifier. `[review]`
- Write one `#Preview` per view at the end of the file, with in-memory data. `[review]`
- Never call `MinoCore` in `body`. The model subscribes from `.task` and keeps the latest value.
  `[review]`
- Take every color from `.mino` and every font from `Font.mino`:
  `.foregroundStyle(.mino.mutedForeground)`, `.font(.mino.body)`. Never write `Color(red:green:blue:)`, a hex value or a named color like
  `.blue`. `[review]`
- Use `Space`, `Radius` and `TouchTarget` from `DesignSystem` for spacing, corners and hit areas.
  `[review]`
- Change colors in `packages/tokens` and run `mise run tokens`. Never edit `Colors.xcassets` or
  `MinoColors.swift`. `[review]`
- Try a new component in the `MinoGallery` app before using it in a screen. `[review]`

**Why** (`Model`, not `ViewModel`): `ViewModel` is the `ObservableObject`-era name, and the type
here is plain Observation state that several views may share.

Good:

```swift
@Observable
final class ComposerModel {
    private(set) var attachments: [Attachment] = []

    func clear() {
        attachments.removeAll()
    }
}

struct ComposerView: View {
    @State private var model = ComposerModel()

    var body: some View {
        Button(.composerClear) {
            model.clear()
        }
    }
}
```

## 11. Localization

English is the development language and Korean the only translation. All user-facing text comes
from `Localizable.xcstrings` through generated symbols.

- Never pass a string literal as the text argument of `Text`, `Button`, `Label`, `Toggle`,
  `TextField`, `Section`, `NavigationLink`, `Picker` and similar. `[lint]`
  (`no_string_literal_in_view`)
- Never pass a literal to `navigationTitle`, `accessibilityLabel`, `accessibilityHint`, `alert`,
  `confirmationDialog` or `help`. `[lint]` (`no_string_literal_in_modifier`)
- Never use `NSLocalizedString`, `LocalizedStringKey(...)` or `String(localized: "literal")`.
  `[lint]` (`no_legacy_localization`)
- Use symbols in views, `Text(.composerSend)`, and in code, `String(localized: .composerSend)`.
  `[review]`
- Use `Text(verbatim:)` for user content and text that must stay untranslated. `[review]`
- Name keys in lowerCamelCase, feature first: `inboxEmptyTitle`, `composerSend`. Never use the
  English text as a key. `[review]`
- Pass dynamic values as typed arguments of the entry. Never concatenate translated fragments.
  `[review]`
- Format numbers, dates, durations and sizes with `.formatted()` and `Measurement`, never
  `String(format:)`. `[review]`
- Add the Korean translation in the same change. An entry in state "new" or "needs review" fails
  review. `[review]`
- Keep user-visible text out of `MinoCore` and the Rust core. Return typed values and render
  them in the app. `[review]`

Example: `Text(.inboxSessionCount(count))`, not `Text("Sessions: " + String(count))`.

## 12. Logging

- Use `os.Logger`. Never use `print`, `debugPrint`, `dump` or `NSLog`. `[lint]` (`no_print`)
- Declare one logger per category as a static member of `Logger`: `Logger.daemon`.
  `[review]`
- Keep the default privacy. Mark user content `.private`. Treat prompts, transcripts, file paths,
  and host and project names as private. `[review]`
- Use `privacy: .public` only for static, non-personal values. `[lint]` (`no_log_public_privacy`)
- Never log a whole value from the core. Log an error as `String(describing: error)` with `.private`.
  `[review]`

Good:

```swift
extension Logger {
    nonisolated static let daemon = Logger(subsystem: "ai.minocorp.mino", category: "daemon")
}

Logger.daemon.error("connect failed: \(String(describing: error), privacy: .private)")
```

## 13. The Rust core

The protocol, the connections and the synced state live in Rust. `crates/mino-client` holds them
for every client, and `crates/mino-mobile` is the thin UniFFI layer over it. UniFFI generates Swift
bindings into the `MinoCore` package, beside the Swift code that wraps them. Rust code there
follows `docs/style/rust.md`.

- Run `mise run apple:core` after every Rust change. Xcode does not build Rust. `[review]`
- Never edit or commit `Generated/` or `MinoCoreFFI.xcframework`. Both are output of
  `mise run apple:core` and ignored by git. `[review]`
- The Mac app ships `mino-daemon` inside its bundle. `mise run macos:generate` builds it before
  the project. `[review]`
- Screens use the stores and value types `MinoCore` exposes. Never call a generated function or
  object from the apps. `[review]`
- Turn core callbacks into `AsyncStream`. A store implements the generated listener and yields into
  the continuation, and a model reads it with `for await` in `.task`. `[review]`
- Keep the boundary coarse: one call per user action or screen state, never one per row or
  character. `[review]`
- Hand typed values across the boundary, not JSON strings. `[review]`

**Why** (stores, not bindings in screens): the generated API follows the shape of the Rust code and
changes with it. A store keeps that churn in one package and gives screens Swift types and
`AsyncSequence`.

Good:

```swift
public nonisolated struct HomeStore: Sendable {
    let core: Core

    public func home() -> AsyncStream<Home> {
        AsyncStream(bufferingPolicy: .bufferingNewest(1)) { continuation in
            let watch = core.watchHome(listener: HomeFeed(continuation: continuation))
            continuation.onTermination = { _ in watch.cancel() }
        }
    }
}
```

## 14. Testing

Swift Testing for unit tests. XCUITest only for end-to-end flows, in `Tests/UITests`.

- Use `@Test` and `#expect`. Never use `XCTAssert*`, `XCTFail` or `XCTUnwrap` outside UI tests.
  `[lint]` (`no_xctest_assertions`)
- Write each suite as a `struct` named `<Subject>Tests`, one per file. Omit `@Suite` unless a
  trait needs it. `[review]`
- Name each test as a sentence with a raw identifier (Swift 6.2), and keep `@Test` on the same
  line as `func`. `[review]`
- Test one behavior per test. Separate arrange, act and assert with blank lines. `[review]`
- Use `try #require` for preconditions. Never use `guard` or `!` in tests. `[lint]`
  (`force_unwrapping`, `force_try`)
- Use `@Test(arguments:)` for input tables. Never loop inside a test. `[review]`
- Assert failures with `#expect(throws: PromptError.empty)`. `[review]`
- Use `confirmation` for events. Never sleep. Inject a `Clock`. `[review]`
- Test Rust logic in Rust. Test a store against the real core and a daemon on a temporary
  `MINO_HOME`. Do not mock the core. `[review]`
- Build fixtures with `makeX(...)` functions that have default arguments. Keep helpers
  `private`. `[review]`
- In UI tests, find elements by `AccessibilityID` constants. Never use coordinates or localized
  text. `[review]`
- In UI tests, wait with `waitForExistence(timeout:)`. Launch against a daemon on a temporary
  `MINO_HOME`, with a fixed locale. `[review]`

Good:

```swift
struct PromptTests {
    @Test func `a prompt drops surrounding whitespace`() throws {
        let prompt = try makePrompt("  fix the build \n")

        #expect(prompt.text == "fix the build")
    }

    @Test(arguments: ["", " \n "])
    func `a blank prompt is rejected`(text: String) {
        #expect(throws: PromptError.empty) {
            try makePrompt(text)
        }
    }
}
```

## 15. Do not

- Do not write comments of any kind. `[lint]`
- Do not use `!`, `as!`, `try!` or implicitly unwrapped optionals. `[lint]`
- Do not use `print`, `DispatchQueue`, `Task.detached`, Combine or `ObservableObject`. `[lint]`
- Do not use `@unchecked Sendable`, `nonisolated(unsafe)` or `@preconcurrency`. `[lint]`
- Do not write string literals in SwiftUI text. `[lint]`
- Do not write `default` in a switch over your own enums, or use `fileprivate`. `[lint]`
- Do not name types `Manager`, `Helper`, `Util`, `Impl` or `ViewModel`. `[lint]`
- Do not edit or commit generated core bindings. `[review]`
- Do not write a color, font size or spacing value that `DesignSystem` already names. `[review]`
- Do not disable a lint rule inline. `[lint]`
- Do not use TCA, Redux or another state framework. `[review]`
- Do not add a dependency for what the standard library or Apple frameworks already do.
  `[review]`
