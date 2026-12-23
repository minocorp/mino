import MinoCore

enum CheckoutChoice: Hashable {
    case current
    case branch(String)
    case worktree

    var checkout: Checkout {
        switch self {
        case .current:
            .current
        case .branch(let name):
            .branch(name: name)
        case .worktree:
            .worktree
        }
    }
}
