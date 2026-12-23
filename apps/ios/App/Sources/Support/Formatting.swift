import Foundation
import MinoCore

enum Age {
    static func resource(since date: Date, now: Date) -> LocalizedStringResource {
        let minutes = Int(now.timeIntervalSince(date) / secondsPerMinute)
        if minutes < 1 {
            return .ageNow
        }
        if minutes < minutesPerHour {
            return .ageMinutes(minutes)
        }
        let hours = minutes / minutesPerHour
        if hours < hoursPerDay {
            return .ageHours(hours)
        }
        return .ageDays(hours / hoursPerDay)
    }

    static func sentence(since date: Date, now: Date = .now) -> String {
        guard now.timeIntervalSince(date) >= secondsPerMinute else {
            return String(localized: .ageJustNow)
        }
        return String(localized: .ageAgo(String(localized: resource(since: date, now: now))))
    }

    private static let secondsPerMinute = 60.0
    private static let minutesPerHour = 60
    private static let hoursPerDay = 24
}

enum Elapsed {
    static func text(milliseconds: UInt64) -> String {
        formatted(seconds: Int64(milliseconds / millisecondsPerSecond))
    }

    static func text(since start: Date, now: Date) -> String {
        formatted(seconds: max(0, Int64(now.timeIntervalSince(start))))
    }

    private static func formatted(seconds: Int64) -> String {
        Duration.seconds(seconds)
            .formatted(
                .units(allowed: [.hours, .minutes, .seconds], width: .narrow, maximumUnitCount: 2)
            )
    }

    private static let millisecondsPerSecond: UInt64 = 1000
}

extension Date {
    init(milliseconds: UInt64) {
        self.init(timeIntervalSince1970: Double(milliseconds) / Self.millisecondsPerSecond)
    }

    private static let millisecondsPerSecond = 1000.0
}

enum FilePath {
    static func name(_ path: String) -> String {
        path.split(separator: "/").last.map(String.init) ?? path
    }

    static func folder(_ path: String) -> String {
        guard let cut = path.lastIndex(of: "/") else { return "" }
        return String(path[..<cut])
    }
}

extension String {
    var sentenceCased: String {
        prefix(1).uppercased() + dropFirst()
    }

    var trimmed: String {
        trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
