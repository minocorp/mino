import Foundation
import SwiftUI

enum GalleryPage: String, CaseIterable, Identifiable {
    case colors
    case typography
    case shapes
    case components
    case markdown
    case streaming
    case diff

    var id: String { rawValue }

    static var launchPath: [Self] {
        guard let name = UserDefaults.standard.string(forKey: "page"),
            let page = Self(rawValue: name)
        else { return [] }
        return [page]
    }

    var title: String {
        switch self {
        case .colors:
            "Colors"
        case .typography:
            "Typography"
        case .shapes:
            "Space and radius"
        case .components:
            "Components"
        case .markdown:
            "Markdown"
        case .streaming:
            "Streaming"
        case .diff:
            "Diff"
        }
    }

    @ViewBuilder
    var view: some View {
        switch self {
        case .colors:
            ColorsView()
        case .typography:
            TypographyView()
        case .shapes:
            ShapesView()
        case .components:
            ComponentsView()
        case .markdown:
            MarkdownSampleView()
        case .streaming:
            StreamingView()
        case .diff:
            DiffSampleView()
        }
    }
}
