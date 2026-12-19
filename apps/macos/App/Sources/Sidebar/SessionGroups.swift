import Foundation
import MinoCore

enum Grouping: String, Codable, CaseIterable, Identifiable {
    case flat
    case status
    case project
    case host

    var id: Self {
        self
    }

    var label: LocalizedStringResource {
        switch self {
        case .flat:
            .groupingNone
        case .status:
            .groupingStatus
        case .project:
            .groupingProject
        case .host:
            .groupingHost
        }
    }
}

enum StatusGroup: Int, Comparable {
    case needsYou
    case working
    case idle

    static func < (left: Self, right: Self) -> Bool {
        left.rawValue < right.rawValue
    }

    var name: String {
        switch self {
        case .needsYou:
            String(localized: .groupNeedsYou)
        case .working:
            String(localized: .groupWorking)
        case .idle:
            String(localized: .groupIdle)
        }
    }
}

struct HeldRow: Equatable {
    let ref: SessionRef
    let group: StatusGroup
}

struct ListGroup: Identifiable {
    let id: String
    let name: String
    let isOffline: Bool
    var items: [InboxItem]
}

enum SessionGroups {
    static func status(of item: InboxItem) -> StatusGroup {
        if item.isOffline {
            return .idle
        }
        if item.session.status == .working {
            return .working
        }
        let needsYou =
            item.session.isUnread || item.session.status == .question
            || item.session.status == .failed
        return needsYou ? .needsYou : .idle
    }

    static func search(_ items: [InboxItem], for query: String) -> [InboxItem] {
        let words = query.trimmed
        guard !words.isEmpty else { return items }
        return items.filter { item in
            [item.session.title, item.project ?? noProject, item.hostName]
                .joined(separator: " ")
                .localizedStandardContains(words)
        }
    }

    static func group(_ items: [InboxItem], by grouping: Grouping, held: HeldRow?) -> [ListGroup] {
        var groups: [ListGroup] = []
        var index: [String: Int] = [:]
        for item in items {
            let key = name(of: item, by: grouping, held: held)
            if let at = index[key.id] {
                groups[at].items.append(item)
            } else {
                index[key.id] = groups.count
                let isOffline = grouping == .host && item.isOffline
                groups.append(
                    ListGroup(id: key.id, name: key.name, isOffline: isOffline, items: [item])
                )
            }
        }
        guard grouping == .status else { return groups }
        return groups.sorted { (Int($0.id) ?? 0) < (Int($1.id) ?? 0) }
    }

    static var noProject: String {
        String(localized: .noProject)
    }

    private static func name(
        of item: InboxItem,
        by grouping: Grouping,
        held: HeldRow?,
    ) -> (id: String, name: String) {
        switch grouping {
        case .flat:
            return ("", "")
        case .project:
            let project = item.project ?? noProject
            return (project, project)
        case .host:
            return (item.host, item.hostName)
        case .status:
            var group = status(of: item)
            if let held, group == .idle, held.ref == item.id {
                group = held.group
            }
            return (String(group.rawValue), group.name)
        }
    }
}
