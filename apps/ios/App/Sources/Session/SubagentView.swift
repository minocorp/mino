import DesignSystem
import MinoCore
import SwiftUI

struct SubagentView: View {
    let name: String
    @State private var model: SessionModel
    @Environment(HomeModel.self) private var home

    init(ref: SessionRef, subagent: SubagentID, name: String) {
        self.name = name
        _model = State(initialValue: SessionModel(ref: ref, subagent: subagent))
    }

    var body: some View {
        TranscriptView(model: model, startsAtTop: false, undo: nil, archive: nil)
            .scrollEdgeEffectStyle(.soft, for: .all)
            .safeAreaBar(edge: .bottom) {
                if let since = model.workingSince {
                    DockSurface {
                        WorkingLine(
                            step: model.runningStep,
                            delay: nil,
                            since: since,
                            isWriting: false,
                            stop: nil,
                        )
                        .padding(.trailing, Space.medium)
                        .padding(.vertical, Space.small)
                    }
                }
            }
            .background(.mino.background)
            .navigationTitle(Text(verbatim: name))
            .navigationBarTitleDisplayMode(.inline)
            .failureAlert($model.failure)
            .task {
                await model.follow(home.store)
            }
    }
}

#Preview {
    NavigationStack {
        SubagentView(ref: Sample.ref, subagent: SubagentID(rawValue: "audit"), name: "Audit")
    }
    .environment(HomeModel(computers: [Sample.computer], items: Sample.items))
}
