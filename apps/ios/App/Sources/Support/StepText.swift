import Foundation
import MinoCore

enum StepText {
    static func verb(_ action: Action) -> LocalizedStringResource {
        switch action {
        case .run:
            .stepRan
        case .read:
            .stepRead
        case .edit:
            .stepEdited
        case .search:
            .stepSearched
        case .browse:
            .stepBrowsed
        case .use:
            .stepUsed
        }
    }

    static func progress(_ step: Step?) -> LocalizedStringResource {
        guard let step else { return .progressThinking }
        let target = shownTarget(step)
        switch step.action {
        case .run:
            return .progressRunning(target)
        case .read:
            return .progressReading(target)
        case .edit:
            return .progressEditing(target)
        case .search:
            return .progressSearching(target)
        case .browse:
            return .progressBrowsing(target)
        case .use:
            return .progressUsing(target)
        }
    }

    static func symbol(_ action: Action) -> String {
        switch action {
        case .run:
            "terminal"
        case .read:
            "doc.text"
        case .edit:
            "pencil"
        case .search:
            "magnifyingglass"
        case .browse:
            "globe"
        case .use:
            "wrench.and.screwdriver"
        }
    }

    static func shownTarget(_ step: Step) -> String {
        switch step.action {
        case .read, .edit:
            FilePath.name(step.target)
        case .run, .search, .browse, .use:
            step.target
        }
    }

    static func describe(_ summary: StepSummary) -> String {
        let parts: [LocalizedStringResource?] = [
            summary.edited > 0 ? .summaryEdited(Int(summary.edited)) : nil,
            summary.ran > 0 ? .summaryRan(Int(summary.ran)) : nil,
            summary.read > 0 ? .summaryRead(Int(summary.read)) : nil,
            summary.searched > 0 ? .summarySearched : nil,
            summary.browsed > 0 ? .summaryBrowsed : nil,
            summary.used > 0 ? .summaryUsed(Int(summary.used)) : nil,
        ]
        let texts = parts.compactMap(\.self).map { String(localized: $0) }
        return texts.formatted(.list(type: .and, width: .narrow)).sentenceCased
    }

    static func label(_ label: WorkLabel) -> String {
        switch label {
        case .summary(let summary):
            describe(summary)
        case .worked(let duration):
            String(localized: .workWorkedFor(Elapsed.text(milliseconds: duration)))
        case .stopped:
            String(localized: .workStopped)
        }
    }

    static func looked(_ steps: [StepRow]) -> String {
        let reads = Set(steps.filter { $0.step.action == .read }.map(\.step.target)).count
        let searches = steps.count { $0.step.action == .search }
        let summary = StepSummary(
            edited: 0,
            ran: 0,
            read: UInt32(reads),
            searched: UInt32(searches),
            browsed: 0,
            used: 0,
        )
        return describe(summary)
    }
}

enum EffortText {
    static func name(_ effort: String) -> String {
        names[effort].map { String(localized: $0) } ?? effort.sentenceCased
    }

    private static let names: [String: LocalizedStringResource] = [
        "minimal": .effortMinimal,
        "low": .effortLow,
        "medium": .effortMedium,
        "high": .effortHigh,
        "xhigh": .effortExtraHigh,
        "max": .effortMax,
    ]
}
