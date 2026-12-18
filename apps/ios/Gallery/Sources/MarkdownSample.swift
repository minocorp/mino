enum MarkdownSample {
    static let text = """
        # Fix the reconnect bug

        The phone lost the socket after **sleep**, and `HostLink` never retried. See [the issue](https://github.com/minocorp/mino/issues/1).

        - [x] reproduce on the simulator
        - [ ] add a backoff test
          - nested *item* with ~~old~~ text

        1. First
        2. Second

        > A quote with a list:
        > - one

        | File | Lines |
        |:-----|------:|
        | `link.rs` | 42 |

        ```rust
        fn backoff(attempt: u32) -> Duration {
            let base = Duration::from_secs(1);
            base * 2u32.pow(attempt.min(5)) // cap
        }
        ```

        ---

        Done.

        ```swift
        struct InboxView: View {
            @State private var model = InboxModel()

            var body: some View {
                List(model.sessions) { session in
                    Text(verbatim: session.title)
                }
                .task { await model.load() }
            }
        }
        ```

        ```ts
        export async function connect(address: string): Promise<Link> {
          const link = await openLink({ address, retries: 3 })
          return link
        }
        ```

        ```diff
        - let delay = 1
        + let delay = backoff(attempt)
        ```
        """
}
