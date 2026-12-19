import DesignSystem
import MinoCore
import SwiftUI
import TranscriptUI

struct DiffSampleView: View {
    var body: some View {
        ScrollView(.horizontal) {
            VStack(alignment: .leading, spacing: 0) {
                ForEach(Self.lines) { line in
                    DiffLineView(line: line)
                }
            }
        }
        .background(.mino.background)
    }

    private static let lines = [
        line(.context, old: 12, new: 12, [plain("fn redirect(url: &Url) -> Redirect {")]),
        line(.context, old: 13, new: 13, [plain("    let target = url.path();")]),
        line(
            .removed,
            old: 14,
            new: nil,
            [plain("    Redirect::to("), changed("target"), plain(")")],
        ),
        line(
            .added,
            old: nil,
            new: 14,
            [plain("    Redirect::to("), changed("url.as_str()"), plain(")")],
        ),
        line(.added, old: nil, new: 15, [plain("        .permanent()")]),
        line(.context, old: 15, new: 16, [plain("}")]),
    ]

    private static func line(
        _ kind: DiffKind,
        old: UInt32?,
        new: UInt32?,
        _ spans: [DiffSpan],
    ) -> DiffLine {
        DiffLine(kind: kind, oldNumber: old, newNumber: new, spans: spans)
    }

    private static func plain(_ text: String) -> DiffSpan {
        DiffSpan(text: text, role: nil, isChanged: false)
    }

    private static func changed(_ text: String) -> DiffSpan {
        DiffSpan(text: text, role: nil, isChanged: true)
    }
}

#Preview {
    NavigationStack {
        DiffSampleView()
    }
}
