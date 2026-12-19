import DesignSystem
import SwiftUI

struct Logo: View {
    var body: some View {
        LogoShape()
            .fill(.mino.foreground)
            .aspectRatio(LogoShape.aspectRatio, contentMode: .fit)
            .accessibilityLabel(Text(.appName))
    }
}

nonisolated struct LogoShape: Shape {
    static let aspectRatio = viewBox.width / viewBox.height

    func path(in rect: CGRect) -> Path {
        let scale = min(rect.width / Self.viewBox.width, rect.height / Self.viewBox.height)
        let transform = CGAffineTransform(translationX: rect.minX, y: rect.minY)
            .scaledBy(x: scale, y: scale)
            .translatedBy(x: -Self.viewBox.minX, y: -Self.viewBox.minY)
        var path = SVGPath.path(Self.outline)
        path.addEllipse(in: Self.dot)
        return path.applying(transform)
    }

    private static let viewBox = CGRect(x: 267, y: 448, width: 718, height: 353)
    private static let dot = CGRect(x: 873.8, y: 485.8, width: 110.6, height: 110.6)
    private static let outline = """
        M267.1 639.4C267.1 543.9 347.1 448.8 450.5 448.8C518.5 448.8 550.3 486 567.5 502.7\
        C587.8 485.4 624.4 448.9 689.2 448.9C767.7 448.9 804.4 496.9 822.1 555.4\
        C832 588.5 842.6 646.8 882.6 646.8C893.9 646.8 902 641.1 905.6 639.1\
        C906.5 638.6 917.1 631.5 932.1 631.5C955.7 631.5 980.9 648.3 980.9 682.7\
        C980.9 722.6 936.2 800.7 856.9 800.7C791.7 800.7 746.9 746 732.9 668.5\
        C726.9 635.3 726.6 571 674.6 571C641.4 571 615 602.7 615 643V739.5\
        C615 774.8 590.7 799.9 556.8 799.9C522.8 799.9 498.2 774.9 498.2 740.5V642.3\
        C498.2 602.9 481.7 571 446.6 571C413.8 571 386.8 603.2 386.8 641.8V739.6\
        C386.8 774.1 359.3 799.9 326.7 799.9C294.2 799.9 267.1 775.1 267.1 741.1Z
        """
}

nonisolated enum SVGPath {
    private enum Command: Character {
        case move = "M"
        case curve = "C"
        case vertical = "V"
        case horizontal = "H"
        case close = "Z"
    }

    static func path(_ text: String) -> Path {
        var path = Path()
        var current = CGPoint.zero
        for (letter, values) in commands(in: text) {
            guard let command = Command(rawValue: letter) else { continue }
            switch command {
            case .move:
                current = CGPoint(x: values[0], y: values[1])
                path.move(to: current)
            case .curve:
                for start in stride(
                    from: 0,
                    to: values.count - Self.curveValues + 1,
                    by: Self.curveValues,
                ) {
                    current = CGPoint(x: values[start + 4], y: values[start + 5])
                    path.addCurve(
                        to: current,
                        control1: CGPoint(x: values[start], y: values[start + 1]),
                        control2: CGPoint(x: values[start + 2], y: values[start + 3]),
                    )
                }
            case .vertical:
                current.y = values.last ?? current.y
                path.addLine(to: current)
            case .horizontal:
                current.x = values.last ?? current.x
                path.addLine(to: current)
            case .close:
                path.closeSubpath()
            }
        }
        return path
    }

    private static func commands(in text: String) -> [(Character, [CGFloat])] {
        var result: [(Character, [CGFloat])] = []
        var number = ""
        for character in text + " " {
            if character.isLetter {
                append(number, to: &result)
                number = ""
                result.append((character, []))
            } else if character == " " || character == "," {
                append(number, to: &result)
                number = ""
            } else {
                number.append(character)
            }
        }
        return result
    }

    private static func append(_ number: String, to result: inout [(Character, [CGFloat])]) {
        guard let value = Double(number), !result.isEmpty else { return }
        result[result.count - 1].1.append(CGFloat(value))
    }

    private static let curveValues = 6
}
