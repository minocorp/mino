import DesignSystem
import SwiftUI

struct ShapesView: View {
    private let spaces = [
        Measure(name: "extraSmall", value: Space.extraSmall),
        Measure(name: "small", value: Space.small),
        Measure(name: "medium", value: Space.medium),
        Measure(name: "large", value: Space.large),
        Measure(name: "extraLarge", value: Space.extraLarge),
        Measure(name: "section", value: Space.section),
    ]
    private let radii = [
        Measure(name: "small", value: Radius.small),
        Measure(name: "medium", value: Radius.medium),
        Measure(name: "large", value: Radius.large),
        Measure(name: "extraLarge", value: Radius.extraLarge),
        Measure(name: "dock", value: Radius.dock),
    ]

    var body: some View {
        List {
            Section {
                ForEach(spaces) { space in
                    MeasureRow(measure: space) {
                        Rectangle()
                            .fill(.mino.primary)
                            .frame(width: space.value, height: Space.large)
                    }
                }
            } header: {
                Text(verbatim: "Space")
            }
            Section {
                ForEach(radii) { radius in
                    MeasureRow(measure: radius) {
                        RoundedRectangle(cornerRadius: radius.value)
                            .fill(.mino.muted)
                            .frame(width: TouchTarget.minimum, height: TouchTarget.minimum)
                    }
                }
            } header: {
                Text(verbatim: "Radius")
            }
        }
        .navigationTitle(Text(verbatim: "Space and radius"))
    }
}

private struct Measure: Identifiable {
    let name: String
    let value: CGFloat

    var id: String { name }
}

private struct MeasureRow<Sample: View>: View {
    let measure: Measure
    @ViewBuilder let sample: Sample

    var body: some View {
        HStack(spacing: Space.medium) {
            sample
            Text(verbatim: "\(measure.name) \(measure.value.formatted())")
                .font(.mino.code)
        }
    }
}

#Preview {
    NavigationStack {
        ShapesView()
    }
}
