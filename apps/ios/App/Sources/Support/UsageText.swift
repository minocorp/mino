import Foundation
import MinoCore

enum UsageText {
    static func name(_ limit: UsageLimit) -> LocalizedStringResource {
        switch limit.windowMins {
        case fiveHours:
            .usageFiveHour
        case oneWeek:
            .usageWeekly
        case oneMonth:
            .usageMonthly
        case _:
            .usageLimit
        }
    }

    static func used(_ limit: UsageLimit) -> LocalizedStringResource {
        let name = String(localized: name(limit))
        guard limit.usedPercent < fullPercent else { return .usageReached(name) }
        return .usageUsed(name, percent(limit.usedPercent))
    }

    static func context(_ context: ContextUsage) -> LocalizedStringResource {
        .usageContext(share(context).formatted(.percent.precision(.fractionLength(0))))
    }

    static func tokens(_ context: ContextUsage) -> LocalizedStringResource {
        .usageTokens(compact(context.usedTokens), compact(context.windowTokens))
    }

    static func resets(_ limit: UsageLimit, now: Date) -> LocalizedStringResource? {
        guard let reset = limit.resetsAt else { return nil }
        if Calendar.current.isDate(reset, inSameDayAs: now) {
            return .usageResets(reset.formatted(date: .omitted, time: .shortened))
        }
        if reset.timeIntervalSince(now) < nameableWeekday {
            return .usageResets(reset.formatted(.dateTime.weekday().hour().minute()))
        }
        return .usageResets(reset.formatted(.dateTime.month().day()))
    }

    private static func percent(_ percent: UInt32) -> String {
        (Double(percent) / Double(fullPercent)).formatted(.percent)
    }

    private static func share(_ context: ContextUsage) -> Double {
        guard context.windowTokens > 0 else { return 0 }
        return min(1, Double(context.usedTokens) / Double(context.windowTokens))
    }

    private static func compact(_ tokens: UInt64) -> String {
        tokens.formatted(.number.notation(.compactName).precision(.fractionLength(0...1)))
    }

    private static let fiveHours: UInt32 = 300
    private static let oneWeek: UInt32 = 10_080
    private static let oneMonth: UInt32 = 43_200
    private static let fullPercent: UInt32 = 100
    private static let nameableWeekday: TimeInterval = 6 * 24 * 60 * 60
}

extension UsageLimit {
    var resetsAt: Date? {
        resetsAtMs.map(Date.init(milliseconds:))
    }

    var isNear: Bool {
        usedPercent >= Self.nearPercent
    }

    private static let nearPercent: UInt32 = 90
}
