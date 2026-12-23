import SwiftUI

struct AgeText: View {
    let date: Date

    var body: some View {
        TimelineView(.everyMinute) { context in
            Text(Age.resource(since: date, now: context.date))
        }
    }
}

struct ElapsedText: View {
    let since: Date

    var body: some View {
        TimelineView(.periodic(from: since, by: 1)) { context in
            Text(verbatim: Elapsed.text(since: since, now: context.date))
                .monospacedDigit()
        }
    }
}

#Preview {
    AgeText(date: .now)
}
