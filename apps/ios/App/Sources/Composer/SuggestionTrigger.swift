import MinoCore

enum SuggestionTrigger: Hashable {
    case command(String)
    case file(String)

    init?(text: String) {
        guard let word = text.split(whereSeparator: \.isWhitespace).last,
            text.last?.isWhitespace == false
        else { return nil }
        if word.hasPrefix("@"), !word.dropFirst().contains("@") {
            self = .file(String(word.dropFirst()))
        } else if text.hasPrefix("/"), word.count == text.count {
            self = .command(String(word.dropFirst()))
        } else {
            return nil
        }
    }

    var query: String {
        switch self {
        case .command(let query), .file(let query):
            query
        }
    }

    func completing(_ text: String, with value: String) -> String {
        text.dropLast(query.count) + value + " "
    }
}

struct Suggestion: Identifiable, Equatable {
    let title: String
    let detail: String
    let value: String

    var id: String {
        value
    }

    static func commands(_ commands: [SlashCommand], matching query: String) -> [Self] {
        let matches = commands.filter {
            query.isEmpty || $0.name.localizedCaseInsensitiveContains(query)
        }
        let leading = matches.filter { $0.name.lowercased().hasPrefix(query.lowercased()) }
        let others = matches.filter { !$0.name.lowercased().hasPrefix(query.lowercased()) }
        return (leading + others).prefix(limit)
            .map { command in
                Self(title: "/" + command.name, detail: command.description, value: command.name)
            }
    }

    static func files(_ files: [FileMatch]) -> [Self] {
        files.prefix(limit)
            .map { file in
                Self(
                    title: FilePath.name(file.path),
                    detail: FilePath.folder(file.path),
                    value: file.path,
                )
            }
    }

    private static let limit = 20
}
