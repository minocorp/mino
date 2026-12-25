import DesignSystem
import Foundation
import MinoCore

extension InboxItem {
    typealias Tone = StatusTone

    var tone: Tone? {
        guard !isOffline else { return nil }
        switch session.status {
        case .working:
            return .working
        case .question:
            return .question
        case .failed:
            return .failed
        case .idle:
            return session.isUnread ? .unread : nil
        }
    }

    var isConfirmedFailure: Bool {
        tone == .failed && !session.isUnread
    }

    var isArchiveSuggested: Bool {
        session.isArchiveSuggested && !isOffline
    }

    var place: String {
        [project, hostName].compactMap(\.self).filter { !$0.isEmpty }.joined(separator: " · ")
    }

    var sessionSubtitle: String {
        [project, session.worktreeBranch, hostName]
            .compactMap(\.self)
            .filter { !$0.isEmpty }
            .joined(separator: " · ")
    }

    var updatedAt: Date {
        Date(milliseconds: session.updatedAtMs)
    }

    var workingSince: Date {
        Date(milliseconds: session.workingSinceMs ?? session.updatedAtMs)
    }

    var preview: String {
        switch session.latest {
        case .question(_, let questions):
            questions.first?.text ?? ""
        case .reply(let text, _):
            text
        case .failure(let message):
            message
        case .step, nil:
            ""
        }
    }

    var questionCount: Int {
        guard case .question(_, let questions) = session.latest else { return 0 }
        return questions.count
    }

    var changes: ChangeTotals? {
        guard case .reply(_, let changes) = session.latest, changes.files > 0 else { return nil }
        return changes
    }

    var runningStep: Step? {
        guard case .step(let step) = session.latest else { return nil }
        return step
    }

    func matches(_ words: String) -> Bool {
        [session.title, project ?? "", hostName].contains { $0.localizedStandardContains(words) }
    }
}
