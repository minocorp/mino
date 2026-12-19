import Foundation
import MinoCore

struct Trigger: Equatable {
    enum Kind {
        case file
        case command
    }

    let kind: Kind
    let query: String
    let start: Int
    let end: Int
}

struct Writing: Equatable {
    let text: String
    let caret: Int
}

struct Suggestion: Identifiable, Equatable {
    enum Kind {
        case file
        case folder
        case command
    }

    let kind: Kind
    let label: String
    let note: String
    let value: String

    var id: String {
        value
    }
}

enum Triggers {
    static func at(_ writing: Writing) -> Trigger? {
        let text = writing.text as NSString
        guard writing.caret <= text.length else { return nil }
        let before = text.substring(to: writing.caret)
        let range = NSRange(location: 0, length: (before as NSString).length)
        if let found = command.firstMatch(in: before, range: range) {
            let query = (before as NSString).substring(with: found.range(at: 1))
            return Trigger(kind: .command, query: query, start: 0, end: writing.caret)
        }
        if let found = mention.firstMatch(in: before, range: range) {
            let query = (before as NSString).substring(with: found.range(at: 1))
            let start = writing.caret - (query as NSString).length - 1
            return Trigger(kind: .file, query: query, start: start, end: writing.caret)
        }
        return nil
    }

    static func complete(_ text: String, trigger: Trigger, value: String) -> Writing {
        let source = text as NSString
        let rest = source.substring(from: trigger.end)
        let spacer = rest.first?.isWhitespace == true ? "" : " "
        let written = source.substring(to: trigger.start) + value + spacer
        return Writing(text: written + rest, caret: (written as NSString).length)
    }

    static func beginMention(_ writing: Writing) -> Writing {
        let source = writing.text as NSString
        let before = source.substring(to: min(writing.caret, source.length))
        let spacer = before.last.map { $0.isWhitespace ? "" : " " } ?? ""
        let written = before + spacer + "@"
        return Writing(
            text: written + source.substring(from: min(writing.caret, source.length)),
            caret: (written as NSString).length,
        )
    }

    static func beginCommand(_ writing: Writing) -> Writing {
        Writing(text: writing.text.isEmpty ? "/" : "/ " + writing.text, caret: 1)
    }

    static func commands(_ commands: [SlashCommand], matching query: String) -> [Suggestion] {
        let words = query.lowercased()
        let found = commands.filter { words.isEmpty || $0.name.lowercased().contains(words) }
        let starting = found.filter { $0.name.lowercased().hasPrefix(words) }
        let others = found.filter { !$0.name.lowercased().hasPrefix(words) }
        return (starting + others)
            .map { command in
                Suggestion(
                    kind: .command,
                    label: "/" + command.name,
                    note: command.description,
                    value: "/" + command.name,
                )
            }
    }

    static func files(_ matches: [FileMatch]) -> [Suggestion] {
        matches.map { match in
            Suggestion(
                kind: match.isFolder ? .folder : .file,
                label: FilePath.name(match.path),
                note: FilePath.folder(match.path),
                value: "@" + match.path,
            )
        }
    }

    private static let mention = pattern(#"(?:^|\s)@([^\s@]*)$"#)
    private static let command = pattern(#"^/(\S*)$"#)

    private static func pattern(_ source: String) -> NSRegularExpression {
        do {
            return try NSRegularExpression(pattern: source)
        } catch {
            fatalError("the pattern is valid: \(error)")
        }
    }
}

@Observable
final class ComposerState {
    var caret = 0
    var isFocused = false
    var dismissed: String?
    var cursor = 0
    var cursorQuery = ""
    var matches: [FileMatch] = []
    private(set) var selection = ComposerSelection()
    private(set) var focusToken = 0

    func place(caret: Int) {
        selection = ComposerSelection(caret: caret, token: selection.token + 1)
        self.caret = caret
    }

    func focus() {
        focusToken += 1
    }
}
