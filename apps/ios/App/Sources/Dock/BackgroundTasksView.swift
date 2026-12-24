import DesignSystem
import MinoCore
import SwiftUI

struct BackgroundTasksView: View {
    let tasks: [BackgroundTask]
    let store: SessionStore?
    @State private var path: [BackgroundTask]
    @State private var failure: CoreError?

    init(tasks: [BackgroundTask], store: SessionStore?) {
        self.tasks = tasks
        self.store = store
        let only = tasks.count == 1 ? tasks.filter { $0.entry != nil } : []
        _path = State(initialValue: only)
    }

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                LazyVStack(spacing: 0) {
                    ForEach(tasks) { task in
                        TaskLine(task: task, stop: stop)
                    }
                    if tasks.isEmpty {
                        Text(.backgroundEmpty)
                            .font(.mino.callout)
                            .foregroundStyle(.mino.mutedForeground)
                            .padding(Space.large)
                    }
                }
            }
            .navigationTitle(Text(.backgroundTitle))
            .navigationBarTitleDisplayMode(.inline)
            .navigationDestination(for: BackgroundTask.self) { task in
                TaskOutputView(task: task, isRunning: isRunning(task), store: store, stop: stop)
            }
        }
        .presentationDetents([.medium, .large])
        .failureAlert($failure)
    }

    private func isRunning(_ task: BackgroundTask) -> Bool {
        tasks.contains { $0.id == task.id }
    }

    private func stop(_ task: BackgroundTask) async -> Bool {
        do throws(CoreError) {
            guard let store else { throw .Offline }
            try await store.stopBackground(task)
            return true
        } catch {
            failure = error
            return false
        }
    }
}

private struct TaskLine: View {
    let task: BackgroundTask
    let stop: (BackgroundTask) async -> Bool

    var body: some View {
        HStack(spacing: Space.extraSmall) {
            NavigationLink(value: task) {
                HStack(spacing: Space.small) {
                    Text(verbatim: task.shownTitle)
                        .lineLimit(1)
                        .truncationMode(.middle)
                    Spacer(minLength: Space.small)
                    ElapsedText(since: task.startedAt)
                        .foregroundStyle(.mino.mutedForeground)
                        .fixedSize()
                }
                .font(.mino.callout)
                .frame(minHeight: TouchTarget.minimum)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .disabled(task.entry == nil)
            .accessibilityIdentifier(AccessibilityID.backgroundTask)
            StopTaskButton(task: task, stop: stop)
        }
        .padding(.leading, Space.large)
        .padding(.trailing, Space.extraSmall)
    }
}

private struct StopTaskButton: View {
    let task: BackgroundTask
    let stop: (BackgroundTask) async -> Bool
    @State private var isStopping = false

    var body: some View {
        Button {
            isStopping = true
            Task {
                isStopping = await stop(task)
            }
        } label: {
            RoundIcon(symbol: "stop.fill")
        }
        .buttonStyle(.plain)
        .disabled(isStopping)
        .accessibilityLabel(Text(.backgroundStop))
        .accessibilityIdentifier(AccessibilityID.backgroundStop)
    }
}

private struct TaskOutputView: View {
    let task: BackgroundTask
    let isRunning: Bool
    let store: SessionStore?
    let stop: (BackgroundTask) async -> Bool

    var body: some View {
        StepOutputContent(
            command: task.shownTitle,
            pace: isRunning ? .live : .settling,
            since: isRunning ? task.startedAt : nil,
        ) { () async throws(CoreError) in
            guard let store, let entry = task.entry else { throw .Offline }
            return try await store.output(
                of: entry,
                in: task.subagent.map(SubagentID.init(rawValue:)),
            )
        }
        .navigationTitle(Text(isRunning ? .activityRunning : .stepRan))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if isRunning {
                ToolbarItem(placement: .topBarTrailing) {
                    StopTaskButton(task: task, stop: stop)
                }
            }
        }
    }
}

#Preview {
    BackgroundTasksView(tasks: [Sample.task, Sample.otherTask], store: nil)
}
