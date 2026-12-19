import SwiftUI

@main
struct GalleryApp: App {
    @State private var path = GalleryPage.launchPath

    var body: some Scene {
        WindowGroup {
            NavigationStack(path: $path) {
                List(GalleryPage.allCases) { page in
                    NavigationLink(value: page) {
                        Text(verbatim: page.title)
                    }
                }
                .navigationTitle(Text(verbatim: "Mino Gallery"))
                .navigationDestination(for: GalleryPage.self) { page in
                    page.view
                        .navigationTitle(Text(verbatim: page.title))
                }
            }
        }
    }
}
