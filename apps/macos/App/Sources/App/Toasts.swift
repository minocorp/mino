import DesignSystem
import MinoCore
import SwiftUI

struct ToastAction {
    let label: LocalizedStringResource
    let run: () -> Void
}

struct Toast: Identifiable {
    let id = UUID()
    let title: String
    let detail: String?
    let action: ToastAction?
}

@Observable
final class ToastCenter {
    private(set) var toasts: [Toast] = []

    func show(_ title: String, detail: String? = nil, action: ToastAction? = nil) {
        let toast = Toast(title: title, detail: detail, action: action)
        toasts.append(toast)
        Task {
            try? await Task.sleep(for: Self.lifetime)
            dismiss(toast.id)
        }
    }

    func fail(_ error: CoreError) {
        show(error.message)
    }

    func dismiss(_ id: UUID) {
        toasts.removeAll { $0.id == id }
    }

    private static let lifetime = Duration.seconds(6)
}

struct ToastStack: View {
    let center: ToastCenter

    var body: some View {
        VStack(alignment: .trailing, spacing: Space.small) {
            ForEach(center.toasts) { toast in
                ToastView(toast: toast) {
                    center.dismiss(toast.id)
                }
                .transition(.move(edge: .trailing).combined(with: .opacity))
            }
        }
        .padding(Space.large)
        .animation(.snappy, value: center.toasts.map(\.id))
    }
}

private struct ToastView: View {
    let toast: Toast
    let onDismiss: () -> Void

    var body: some View {
        HStack(alignment: .center, spacing: Space.medium) {
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: toast.title)
                    .font(.mino.body.weight(.medium))
                if let detail = toast.detail {
                    Text(verbatim: detail)
                        .font(.mino.body)
                        .foregroundStyle(.mino.mutedForeground)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if let action = toast.action {
                Button(action.label) {
                    action.run()
                    onDismiss()
                }
                .buttonStyle(.mino(.outline, size: .small))
            }
        }
        .padding(.horizontal, Space.large)
        .padding(.vertical, Space.medium)
        .frame(width: Self.width)
        .background(.mino.popover, in: .rect(cornerRadius: Radius.extraLarge))
        .overlay {
            RoundedRectangle(cornerRadius: Radius.extraLarge)
                .strokeBorder(.mino.border)
        }
        .shadow(
            color: Color(nsColor: .shadowColor).opacity(Self.shadowOpacity),
            radius: Space.medium,
            y: Space.extraSmall,
        )
        .onTapGesture(perform: onDismiss)
    }

    private static let width: CGFloat = 356
    private static let shadowOpacity = 0.25
}
