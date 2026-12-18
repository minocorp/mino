import SwiftUI

public struct MinoFonts: Sendable {
    public var headline: Font { .headline }
    public var body: Font { .body }
    public var callout: Font { .callout }
    public var footnote: Font { .footnote }
    public var caption: Font { .caption }
    public var code: Font { .callout.monospaced() }
}

extension Font {
    public static var mino: MinoFonts { MinoFonts() }
}
