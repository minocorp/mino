import Testing

@testable import Mino

struct SuggestionTriggerTests {
    @Test(arguments: [
        ("/", ""),
        ("/rev", "rev"),
        ("/compact", "compact"),
    ])
    func `slash triggers a command only at the start of text`(text: String, expected: String) {
        #expect(SuggestionTrigger(text: text) == .command(expected))
    }

    @Test(arguments: [
        "hello /rev",
        "/rev ",
        "check path/to/file",
    ])
    func `slash does not trigger mid-message or after whitespace`(text: String) {
        #expect(SuggestionTrigger(text: text) == nil)
    }

    @Test(arguments: [
        ("@", ""),
        ("@main", "main"),
        ("fix @src/login.rs", "src/login.rs"),
    ])
    func `at-sign triggers file mentions anywhere in the message`(text: String, expected: String) {
        #expect(SuggestionTrigger(text: text) == .file(expected))
    }

    @Test(arguments: [
        "user@example.com",
        "@src/login.rs ",
        "@@double",
        "",
    ])
    func `invalid mentions and empty text produce no trigger`(text: String) {
        #expect(SuggestionTrigger(text: text) == nil)
    }

    @Test func `completing replaces the active query and adds a trailing space`() throws {
        let text = "fix @src/log"
        let trigger = try #require(SuggestionTrigger(text: text))

        let completed = trigger.completing(text, with: "src/login.rs")

        #expect(completed == "fix @src/login.rs ")
    }
}
