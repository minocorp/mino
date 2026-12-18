import ProjectDescription

let tuist = Tuist(
    project: .tuist(
        generationOptions: .options(
            warningsAsErrors: .all,
            defaultSwiftVersion: "6",
        )
    )
)
