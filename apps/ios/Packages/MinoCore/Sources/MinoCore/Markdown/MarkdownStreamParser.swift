public final class MarkdownStreamParser: Sendable {
    private let stream = MarkdownStream()

    public init() {}

    public func push(_ text: String) -> MarkdownUpdate {
        stream.push(text: text)
    }

    public func finish() -> [MarkdownBlock] {
        stream.finish()
    }
}
