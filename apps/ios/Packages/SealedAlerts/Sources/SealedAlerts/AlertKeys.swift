import CryptoKit
import Foundation
import Security

public enum AlertKeysError: Error, Sendable {
    case keychain(OSStatus)
}

public enum AlertKeys {
    public static func all() throws(AlertKeysError) -> [String: SymmetricKey] {
        var query = item
        query[kSecMatchLimit] = kSecMatchLimitAll
        query[kSecReturnAttributes] = true
        query[kSecReturnData] = true
        var found: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &found)
        guard status != errSecItemNotFound else { return [:] }
        try check(status)
        let items = found as? [[CFString: Any]] ?? []
        return items.reduce(into: [:]) { keys, item in
            guard let computer = item[kSecAttrAccount] as? String,
                let data = item[kSecValueData] as? Data
            else { return }
            keys[computer] = SymmetricKey(data: data)
        }
    }

    public static func make(for computer: String) throws(AlertKeysError) -> SymmetricKey {
        if let known = try all()[computer] {
            return known
        }
        let key = SymmetricKey(size: .bits256)
        var added = item
        added[kSecAttrAccount] = computer
        added[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        added[kSecValueData] = key.withUnsafeBytes { Data($0) }
        try check(SecItemAdd(added as CFDictionary, nil))
        return key
    }

    public static func remove(for computer: String) throws(AlertKeysError) {
        var removed = item
        removed[kSecAttrAccount] = computer
        let status = SecItemDelete(removed as CFDictionary)
        guard status != errSecItemNotFound else { return }
        try check(status)
    }

    private static func check(_ status: OSStatus) throws(AlertKeysError) {
        guard status == errSecSuccess else { throw .keychain(status) }
    }

    private static var item: [CFString: Any] {
        [
            kSecClass: kSecClassGenericPassword,
            kSecAttrService: "ai.minocorp.mino.alerts",
            kSecUseDataProtectionKeychain: true,
        ]
    }
}

extension SymmetricKey {
    public var text: String {
        withUnsafeBytes { Data($0).base64EncodedString() }
    }
}
