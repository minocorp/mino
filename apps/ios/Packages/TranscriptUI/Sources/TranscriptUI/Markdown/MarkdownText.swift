import DesignSystem
import Foundation
import MinoCore
import SwiftUI

struct MarkdownText {
    let runs: [MarkdownRun]

    var attributed: AttributedString {
        var text = AttributedString()
        for run in runs {
            text.append(piece(for: run))
        }
        return text
    }

    private func piece(for run: MarkdownRun) -> AttributedString {
        var piece = AttributedString(run.text)
        piece.inlinePresentationIntent = intent(for: run.marks)
        if run.marks.contains(.code) {
            piece.backgroundColor = .mino.muted
        }
        if let link = run.link, let url = URL(string: link), url.isWebAddress {
            piece.link = url
        }
        return piece
    }

    private func intent(for marks: [MarkdownMark]) -> InlinePresentationIntent {
        var intent = InlinePresentationIntent()
        for mark in marks {
            switch mark {
            case .strong:
                intent.insert(.stronglyEmphasized)
            case .emphasis:
                intent.insert(.emphasized)
            case .strikethrough:
                intent.insert(.strikethrough)
            case .code:
                intent.insert(.code)
            }
        }
        return intent
    }
}

extension URL {
    var isWebAddress: Bool {
        ["http", "https", "mailto"].contains(scheme?.lowercased() ?? "")
    }
}
