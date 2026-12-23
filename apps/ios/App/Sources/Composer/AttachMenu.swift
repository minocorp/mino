import DesignSystem
import MinoCore
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

enum AttachSource {
    case photos
    case camera
    case files
}

struct AttachMenu: View {
    @Binding var source: AttachSource?
    let begin: (String) -> Void

    var body: some View {
        Menu {
            Button(.composerPhotos, systemImage: "photo") {
                source = .photos
            }
            if CameraView.isAvailable {
                Button(.composerCamera, systemImage: "camera") {
                    source = .camera
                }
            }
            Button(.composerFiles, systemImage: "doc") {
                source = .files
            }
            Divider()
            Button(.composerMention, systemImage: "at") {
                begin("@")
            }
            Button(.composerCommand, systemImage: "slash.circle") {
                begin("/")
            }
        } label: {
            RoundIcon(symbol: "plus")
        }
        .accessibilityLabel(Text(.composerAttach))
        .accessibilityIdentifier(AccessibilityID.composerAttach)
    }
}

private struct AttachmentPickers: ViewModifier {
    @Binding var source: AttachSource?
    let add: ([Upload]) async -> Void
    @State private var photos: [PhotosPickerItem] = []

    func body(content: Content) -> some View {
        content
            .photosPicker(isPresented: shows(.photos), selection: $photos, matching: .images)
            .fileImporter(
                isPresented: shows(.files),
                allowedContentTypes: [.data],
                allowsMultipleSelection: true,
            ) { result in
                guard case .success(let urls) = result else { return }
                Task {
                    await add(UploadSource.files(urls))
                }
            }
            .fullScreenCover(isPresented: shows(.camera)) {
                CameraView { data in
                    source = nil
                    guard let data else { return }
                    Task {
                        guard let photo = await UploadSource.photo(data) else { return }
                        await add([photo])
                    }
                }
                .ignoresSafeArea()
            }
            .onChange(of: photos) { _, picked in
                guard !picked.isEmpty else { return }
                photos = []
                Task {
                    await add(UploadSource.photos(picked))
                }
            }
    }

    private func shows(_ wanted: AttachSource) -> Binding<Bool> {
        Binding {
            source == wanted
        } set: { isShown in
            if !isShown, source == wanted {
                source = nil
            }
        }
    }
}

extension View {
    func attachments(
        from source: Binding<AttachSource?>,
        add: @escaping ([Upload]) async -> Void,
    ) -> some View {
        modifier(AttachmentPickers(source: source, add: add))
    }
}

#Preview {
    @Previewable @State var source: AttachSource?
    AttachMenu(source: $source) { _ in }
}
