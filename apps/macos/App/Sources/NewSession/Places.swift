import MinoCore

struct ChosenPlace {
    let host: Computer
    let project: Project?
}

struct ProjectChoice: Identifiable {
    let id: String
    let name: String
    let note: String
    let place: Place
    let isOffline: Bool
    let isChosen: Bool
}

enum Places {
    static func resolve(_ computers: [Computer], place: Place) -> ChosenPlace? {
        let host =
            computers.first { $0.id == place.host && !$0.isOffline }
            ?? computers.first(where: \.isLocal)
        return host.map { host in
            ChosenPlace(host: host, project: host.projects.first { $0.id == place.project })
        }
    }

    static func projects(_ computers: [Computer], chosen: ChosenPlace) -> [ProjectChoice] {
        var names: [String: [(Computer, Project)]] = [:]
        var order: [String] = []
        for computer in computers {
            for project in computer.projects {
                if names[project.name] == nil {
                    order.append(project.name)
                }
                names[project.name, default: []].append((computer, project))
            }
        }
        return order.flatMap { name -> [ProjectChoice] in
            let located = names[name] ?? []
            let isAmbiguous = Set(located.map(\.0.id)).count < located.count
            if isAmbiguous {
                return located.map { choice(name, note: $0.1.path, located: $0, chosen: chosen) }
            }
            let here = located.first { $0.0.id == chosen.host.id }
            let online = located.first { !$0.0.isOffline }
            guard let picked = here ?? online ?? located.first else { return [] }
            return [choice(name, note: "", located: picked, chosen: chosen)]
        }
    }

    static func hosts(_ computers: [Computer], chosen: ChosenPlace) -> [(Computer, Place)] {
        computers.compactMap { computer in
            let same = computer.projects.first { $0.name == chosen.project?.name }
            if chosen.project != nil, same == nil {
                return nil
            }
            return (computer, Place(host: computer.id, project: same?.id))
        }
    }

    static func noProject(_ host: Computer) -> Place {
        Place(host: host.isOffline ? Place.localHost : host.id, project: nil)
    }

    private static func choice(
        _ name: String,
        note: String,
        located: (Computer, Project),
        chosen: ChosenPlace,
    ) -> ProjectChoice {
        let (computer, project) = located
        return ProjectChoice(
            id: "\(computer.id)/\(project.id)",
            name: name,
            note: note,
            place: Place(host: computer.id, project: project.id),
            isOffline: computer.isOffline,
            isChosen: computer.id == chosen.host.id && project.id == chosen.project?.id,
        )
    }
}

extension Computer {
    var isOffline: Bool {
        state != .connected && state != .connecting
    }
}
