public struct MarkdownParser: Sendable {
    public init() {}

    public func blocks(in text: String) -> [MarkdownBlock] {
        parseMarkdown(text: text)
    }
}
