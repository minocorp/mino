import MinoCore

enum Sample {
    static let choice = ModelChoice(agent: .claude, model: "opus", effort: "high")

    static let project = Project(id: "mino", name: "mino", path: "/Users/me/mino", branch: "main")

    static let catalogs = [
        AgentCatalog(
            agent: .claude,
            name: "Claude Code",
            models: [
                Model(
                    id: "opus",
                    name: "Opus",
                    efforts: ["low", "medium", "high"],
                    defaultEffort: "high",
                    isDefault: true,
                ),
                Model(
                    id: "sonnet",
                    name: "Sonnet",
                    efforts: [],
                    defaultEffort: nil,
                    isDefault: false,
                ),
            ],
            commands: [],
            error: nil,
        )
    ]

    static let computer = Computer(
        id: "mac",
        name: "MacBook Pro",
        os: "macos",
        isLocal: false,
        state: .connected,
        seenAtMs: 0,
        working: 1,
        projects: [project],
        agents: catalogs,
        limits: [AgentLimits(agent: .claude, limits: limits)],
    )

    static let limits = [
        UsageLimit(windowMins: 300, usedPercent: 92, resetsAtMs: nil),
        UsageLimit(windowMins: 10_080, usedPercent: 40, resetsAtMs: nil),
    ]

    static let context = ContextUsage(usedTokens: 82_400, windowTokens: 200_000)

    static let task = BackgroundTask(
        id: "dev",
        title: "bun run dev",
        startedAtMs: 0,
        entry: 3,
        subagent: nil,
    )

    static let otherTask = BackgroundTask(
        id: "watch",
        title: "cargo watch -x test",
        startedAtMs: 0,
        entry: 4,
        subagent: nil,
    )

    static let session = Session(
        id: "fix-login",
        title: "Fix the login redirect",
        choice: choice,
        project: "mino",
        worktreeBranch: nil,
        pullRequest: nil,
        status: .working,
        isUnread: true,
        isArchived: false,
        isArchiveSuggested: false,
        isPinned: false,
        queued: [],
        updatedAtMs: 0,
        workingSinceMs: nil,
        latest: .step(step: step.step),
        background: [task, otherTask],
        delay: nil,
        context: context,
    )

    static let item = InboxItem(
        host: "mac",
        hostName: "MacBook Pro",
        isOffline: false,
        project: "mino",
        session: session,
    )

    static let asking = InboxItem(
        host: "mac",
        hostName: "MacBook Pro",
        isOffline: false,
        project: "mino",
        session: Session(
            id: "cache",
            title: "Move the cache",
            choice: choice,
            project: "mino",
            worktreeBranch: nil,
            pullRequest: nil,
            status: .question,
            isUnread: true,
            isArchived: false,
            isArchiveSuggested: false,
            isPinned: false,
            queued: [],
            updatedAtMs: 0,
            workingSinceMs: nil,
            latest: .question(entry: 1, questions: questions),
            background: [],
            delay: nil,
            context: nil,
        ),
    )

    static let items = [asking, item]

    static let queued = QueuedMessage(
        id: "queued",
        model: "opus",
        effort: "high",
        draft: Draft(text: "Commit it when you are done", attachments: []),
    )

    static let ref = SessionRef(
        computer: ComputerID(rawValue: "mac"),
        session: SessionID(rawValue: "fix-login"),
    )

    static let questions = [
        Question(
            text: "Where should the cache live?",
            options: [
                QuestionOption(label: "SQLite", description: "One file beside the app"),
                QuestionOption(label: "Redis", description: "A separate server"),
            ],
            isMultiple: false,
        )
    ]

    static let step = StepRow(
        id: 3,
        step: Step(
            action: .edit,
            target: "src/login.rs",
            status: .done,
            added: 12,
            removed: 3,
            subagent: nil,
            isBackground: false,
        ),
    )

    static let agent = StepRow(
        id: 4,
        step: Step(
            action: .use,
            target: "Audit the redirect tests",
            status: .running,
            added: 0,
            removed: 0,
            subagent: Subagent(
                id: "audit",
                role: "Explore",
                startedAtMs: 0,
                endedAtMs: nil,
                doing: Activity(action: .read, target: "tests/login.rs"),
            ),
            isBackground: false,
        ),
    )

    static let images = [
        ShownImage(
            id: "light",
            mediaType: "image/png",
            caption: "Light",
            width: 1_206,
            height: 2_622,
        ),
        ShownImage(
            id: "dark",
            mediaType: "image/png",
            caption: "Dark",
            width: 1_206,
            height: 2_622,
        ),
    ]

    static let turn = TurnOutline(
        id: 1,
        startedAtMs: 0,
        wokenBy: nil,
        rows: [
            .message(
                message: Message(id: 1, draft: Draft(text: session.title, attachments: [])),
                opensTurn: true,
            ),
            .text(id: 2, text: "The redirect drops the query string, so I keep the whole URL."),
            .steps(id: 3, groups: [.single(step: step)]),
        ],
        waiting: [],
        running: nil,
        question: nil,
        ending: .done(durationMs: 42_000),
        showsStopped: false,
        changes: [FileChange(path: "src/login.rs", added: 12, removed: 3)],
    )

    static let diffFile = DiffFile(
        path: "src/login.rs",
        added: 1,
        removed: 1,
        hunks: [
            DiffHunk(
                hiddenBefore: 12,
                context: "fn redirect(url: &Url) -> Redirect {",
                lines: [
                    diffLine(.context, old: 13, new: 13, text: "    let target = url.path();"),
                    diffLine(.removed, old: 14, new: nil, text: "    Redirect::to(target)"),
                    diffLine(.added, old: nil, new: 14, text: "    Redirect::to(url.as_str())"),
                ],
            )
        ],
    )

    private static func diffLine(
        _ kind: DiffKind,
        old: UInt32?,
        new: UInt32?,
        text: String,
    ) -> DiffLine {
        DiffLine(
            kind: kind,
            oldNumber: old,
            newNumber: new,
            spans: [DiffSpan(text: text, role: nil, isChanged: false)],
        )
    }
}
