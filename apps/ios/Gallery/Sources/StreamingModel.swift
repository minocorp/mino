import Foundation
import MinoCore

@Observable
final class StreamingModel {
    private(set) var rows: [StreamingRow] = []
    private(set) var generation = 0

    @ObservationIgnored private var settledCount = 0

    func restart() {
        generation += 1
    }

    func stream() async {
        rows = []
        settledCount = 0
        let parser = MarkdownStreamParser()
        let text = String(repeating: MarkdownSample.text + "\n\n", count: Self.repeats)
        for chunk in text.chunked(by: Self.chunkLength) {
            let update = await Self.push(chunk, to: parser)
            apply(update)
            guard (try? await Task.sleep(for: Self.frame)) != nil else { return }
        }
        let rest = await Self.finish(parser)
        apply(MarkdownUpdate(finished: rest, tail: nil))
    }

    private func apply(_ update: MarkdownUpdate) {
        rows.removeLast(rows.count - settledCount)
        for block in update.finished {
            rows.append(StreamingRow(id: settledCount, block: block))
            settledCount += 1
        }
        if let tail = update.tail {
            rows.append(StreamingRow(id: settledCount, block: tail))
        }
    }

    @concurrent
    private static func push(
        _ chunk: String,
        to parser: MarkdownStreamParser,
    ) async -> MarkdownUpdate {
        parser.push(chunk)
    }

    @concurrent
    private static func finish(_ parser: MarkdownStreamParser) async -> [MarkdownBlock] {
        parser.finish()
    }

    private static let repeats = 4
    private static let chunkLength = 24
    private static let frame = Duration.milliseconds(16)
}

struct StreamingRow: Identifiable {
    let id: Int
    let block: MarkdownBlock
}

extension String {
    func chunked(by length: Int) -> [String] {
        var chunks: [String] = []
        var rest = self[...]
        while !rest.isEmpty {
            chunks.append(String(rest.prefix(length)))
            rest = rest.dropFirst(length)
        }
        return chunks
    }
}
