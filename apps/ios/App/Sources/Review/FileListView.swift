import DesignSystem
import MinoCore
import SwiftUI

struct FileListView: View {
    let files: [DiffFile]
    let open: (DiffFile) -> Void

    var body: some View {
        NavigationStack {
            List(files) { file in
                Button {
                    open(file)
                } label: {
                    HStack(spacing: Space.small) {
                        VStack(alignment: .leading, spacing: ReadingLine.compact) {
                            Text(verbatim: FilePath.name(file.path))
                                .font(.mino.bodyMedium)
                                .foregroundStyle(.mino.foreground)
                            Text(verbatim: FilePath.folder(file.path))
                                .font(.mino.footnote)
                                .foregroundStyle(.mino.mutedForeground)
                        }
                        Spacer()
                        LineCounts(added: file.added, removed: file.removed)
                    }
                }
                .listRowBackground(Color.clear)
                .accessibilityIdentifier(AccessibilityID.changesFile)
            }
            .listStyle(.plain)
            .navigationTitle(Text(.changesList))
            .navigationBarTitleDisplayMode(.inline)
        }
        .presentationDetents([.medium, .large])
    }
}

#Preview {
    FileListView(files: [Sample.diffFile]) { _ in }
}
