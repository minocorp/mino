import CoreGraphics

nonisolated public enum Radius {
    public static let small: CGFloat = base * 0.6
    public static let medium: CGFloat = base * 0.8
    public static let large: CGFloat = base
    public static let extraLarge: CGFloat = base * 1.4

    private static let base: CGFloat = 8
}
