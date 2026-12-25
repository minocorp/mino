import Foundation
import Testing

@testable import Mino

struct ScannedCodeTests {
    @Test(arguments: [
        ("mino://add?address=100.64.0.2", "100.64.0.2"),
        ("MINO://add?address=mac.tail.ts.net", "mac.tail.ts.net"),
        ("  mino://add?address=studio  ", "studio"),
        ("100.64.0.1", "100.64.0.1"),
        ("  mac  ", "mac"),
    ])
    func `payload parsing extracts address from mino links and plain hosts`(
        payload: String,
        expected: String,
    ) {
        #expect(ScannedCode.address(in: payload) == expected)
    }

    @Test func `url parsing extracts address from a valid mino link`() throws {
        let url = try #require(URL(string: "mino://add?address=100.64.0.9"))

        #expect(ScannedCode.address(in: url) == "100.64.0.9")
    }

    @Test(arguments: [
        "https://example.com/add?address=100.64.0.9",
        "mino://add",
        "mino://add?address=",
        "mino://add?address=%20%20",
    ])
    func `url parsing rejects non-mino schemes and missing addresses`(raw: String) throws {
        let url = try #require(URL(string: raw))

        #expect(ScannedCode.address(in: url) == nil)
    }
}
