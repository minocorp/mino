import SwiftUI

@main
struct GalleryApp: App {
    var body: some Scene {
        WindowGroup {
            NavigationStack {
                List {
                    NavigationLink {
                        ColorsView()
                    } label: {
                        Text(verbatim: "Colors")
                    }
                    NavigationLink {
                        TypographyView()
                    } label: {
                        Text(verbatim: "Typography")
                    }
                    NavigationLink {
                        ShapesView()
                    } label: {
                        Text(verbatim: "Space and radius")
                    }
                }
                .navigationTitle(Text(verbatim: "Mino Gallery"))
            }
        }
    }
}
