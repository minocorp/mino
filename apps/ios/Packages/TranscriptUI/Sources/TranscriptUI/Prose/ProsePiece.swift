import Foundation
import MinoCore

struct ProsePiece {
    let text: String
    let marks: [MarkdownMark]
    let link: URL?

    var isCode: Bool {
        marks.contains(.code)
    }

    static func pieces(of runs: [MarkdownRun]) -> [Self] {
        runs.map { run in
            let link = run.link.flatMap { URL(string: $0) }
            return Self(
                text: run.text,
                marks: run.marks,
                link: link.flatMap { $0.isWebAddress ? $0 : nil },
            )
        }
    }

    static func pieces(of markdown: String) -> [Self] {
        let options = AttributedString.MarkdownParsingOptions(
            interpretedSyntax: .inlineOnlyPreservingWhitespace
        )
        guard let source = try? AttributedString(markdown: markdown, options: options) else {
            return [Self(text: markdown, marks: [], link: nil)]
        }
        return source.runs.map { run in
            Self(
                text: String(source[run.range].characters),
                marks: marks(of: run.inlinePresentationIntent ?? []),
                link: nil,
            )
        }
    }

    private static func marks(of intent: InlinePresentationIntent) -> [MarkdownMark] {
        let known: [(InlinePresentationIntent, MarkdownMark)] = [
            (.stronglyEmphasized, .strong),
            (.emphasized, .emphasis),
            (.strikethrough, .strikethrough),
            (.code, .code),
        ]
        return known.filter { intent.contains($0.0) }.map(\.1)
    }
}

extension URL {
    var isWebAddress: Bool {
        ["http", "https", "mailto"].contains(scheme?.lowercased() ?? "")
    }
}
