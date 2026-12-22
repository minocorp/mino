import Foundation

enum Preferences {
    enum Key: String {
        case route = "mino-view"
        case place = "mino-place"
        case choice = "mino-model"
        case grouping = "mino-grouping"
        case sorting = "mino-sorting"
        case drafts = "mino-drafts"
        case sidebar = "mino-sidebar"
        case sidebarWidth = "mino-sidebar-width"
        case panels = "mino-panels"
    }

    static func value<Value: Decodable>(_ key: Key, as type: Value.Type) -> Value? {
        guard let data = UserDefaults.standard.data(forKey: key.rawValue) else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }

    static func set<Value: Encodable>(_ value: Value, for key: Key) {
        guard let data = try? JSONEncoder().encode(value) else { return }
        UserDefaults.standard.set(data, forKey: key.rawValue)
    }
}
