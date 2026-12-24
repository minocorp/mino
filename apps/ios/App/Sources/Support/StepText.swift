import Foundation
import MinoCore

enum StepText {
    static func verb(_ step: Step) -> LocalizedStringResource {
        step.status == .running && step.isBackground ? activity(step) : verb(step.action)
    }

    private static func verb(_ action: Action) -> LocalizedStringResource {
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

    static func ending(_ task: EndedTask) -> LocalizedStringResource {
        let title = task.title.isEmpty ? String(localized: .backgroundTask) : task.title
        return switch task.status {
        case .done, .running:
            .wokenDone(title)
        case .failed:
            .wokenFailed(title)
        case .stopped:
            .wokenStopped(title)
        }
    }

    static func progress(_ delay: Delay) -> LocalizedStringResource {
        switch delay {
        case .compacting:
            .progressCompacting
        case .retrying(let attempt?, let limit?):
            .progressRetryingCount(Int(attempt), Int(limit))
        case .retrying:
            .progressRetrying
        }
    }

    static func progress(_ step: Step?) -> LocalizedStringResource {
        guard let step else { return .progressThinking }
        guard step.subagent == nil else { return .progressAgent(step.target) }
        return progress(Activity(action: step.action, target: step.target))
    }

    static func progress(_ activity: Activity) -> LocalizedStringResource {
        let target = shownTarget(activity)
        return switch activity.action {
        case .run:
            .progressRunning(target)
        case .read:
            .progressReading(target)
        case .edit:
            .progressEditing(target)
        case .search:
            .progressSearching(target)
        case .browse:
            .progressBrowsing(target)
        case .use:
            .progressUsing(target)
        }
    }

    static func activity(_ step: Step?) -> LocalizedStringResource {
        switch step?.action {
        case _ where step?.subagent != nil:
            .activityAgent
        case .run:
            .activityRunning
        case .read:
            .activityReading
        case .edit:
            .activityEditing
        case .search:
            .activitySearching
        case .browse:
            .activityBrowsing
        case .use:
            .activityUsing
        case nil:
            .progressThinking
        }
    }

    static func shownTarget(_ step: Step) -> String {
        shownTarget(Activity(action: step.action, target: step.target))
    }

    private static func shownTarget(_ activity: Activity) -> String {
        switch activity.action {
        case .read, .edit:
            FilePath.name(activity.target)
        case .run, .search, .browse, .use:
            activity.target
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
            summary.delegated > 0 ? .summaryDelegated(Int(summary.delegated)) : nil,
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

    static func describe(_ steps: [Step]) -> String {
        let targets = Dictionary(grouping: steps, by: \.action)
            .mapValues { steps in steps.map(\.target) }
        let distinct = { (action: Action) in UInt32(Set(targets[action] ?? []).count) }
        let all = { (action: Action) in UInt32(targets[action]?.count ?? 0) }
        return describe(
            StepSummary(
                edited: distinct(.edit),
                ran: all(.run),
                read: distinct(.read),
                searched: all(.search),
                browsed: all(.browse),
                used: distinct(.use),
                delegated: 0,
            )
        )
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
