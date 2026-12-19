import DesignSystem
import MinoCore
import SwiftUI

struct ConversationView: View {
    let model: SessionModel
    @State private var position = ScrollPosition(edge: .bottom)
    @State private var isAtBottom = true
    @State private var followsUntil = Date.distantPast

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                if model.isLoadingEarlier {
                    Spinner()
                        .frame(maxWidth: .infinity)
                        .padding(.bottom, Space.extraLarge)
                }
                ForEach(model.turns) { turn in
                    TurnView(turn: turn, model: model, isLast: turn.id == model.turns.last?.id)
                        .padding(.bottom, Self.turnGap)
                        .id(turn.id)
                }
            }
            .scrollTargetLayout()
            .padding(.horizontal, Layout.readingPadding)
            .padding(.top, Space.large + Space.extraSmall)
            .padding(.bottom, Space.small)
            .frame(maxWidth: Layout.readingWidth)
            .frame(maxWidth: .infinity)
        }
        .scrollPosition($position)
        .defaultScrollAnchor(.bottom, for: .initialOffset)
        .defaultScrollAnchor(.top, for: .alignment)
        .onScrollGeometryChange(for: ScrollState.self) { geometry in
            ScrollState(
                height: geometry.contentSize.height,
                gap: geometry.contentSize.height - geometry.visibleRect.maxY,
                top: geometry.contentOffset.y,
            )
        } action: { old, new in
            follow(from: old, to: new)
        }
        .onChange(of: model.revision) {
            if isAtBottom {
                followsUntil = .now.addingTimeInterval(Self.followWindow)
                position.scrollTo(edge: .bottom)
            }
        }
        .onChange(of: model.endRequest) {
            withAnimation(.snappy) {
                position.scrollTo(edge: .bottom)
            }
        }
        .onChange(of: model.isLoadingEarlier) {
            if !model.isLoadingEarlier, let anchor = model.earlierAnchor {
                position.scrollTo(id: anchor, anchor: .top)
            }
        }
        .overlay(alignment: .bottom) {
            if !isAtBottom {
                ScrollToEndButton {
                    withAnimation(.snappy) {
                        position.scrollTo(edge: .bottom)
                    }
                }
                .padding(.bottom, Space.small)
                .transition(.opacity)
            }
        }
        .animation(.snappy(duration: Self.fade), value: isAtBottom)
    }

    private func follow(from old: ScrollState, to new: ScrollState) {
        if new.height != old.height, Date.now < followsUntil {
            position.scrollTo(edge: .bottom)
        }
        isAtBottom = new.gap < Self.stickiness
        if new.top < Self.earlierReach, new.height > 0 {
            model.loadEarlier()
        }
    }

    private static let turnGap: CGFloat = 40
    private static let stickiness: CGFloat = 48
    private static let earlierReach: CGFloat = 400
    private static let fade = 0.15
    private static let followWindow: TimeInterval = 0.6
}

private struct ScrollState: Equatable {
    let height: CGFloat
    let gap: CGFloat
    let top: CGFloat
}

private struct ScrollToEndButton: View {
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: "arrow.down")
                .font(.system(size: Self.symbolSize, weight: .medium))
                .frame(width: Self.side, height: Self.side)
                .background(.mino.background, in: .rect(cornerRadius: Radius.large))
                .overlay {
                    RoundedRectangle(cornerRadius: Radius.large)
                        .strokeBorder(.mino.input)
                }
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .shadow(color: Color(nsColor: .shadowColor).opacity(Self.shadowOpacity), radius: 2, y: 1)
        .help(Text(.scrollToEnd))
        .accessibilityLabel(Text(.scrollToEnd))
    }

    private static let side: CGFloat = 32
    private static let symbolSize: CGFloat = 14
    private static let shadowOpacity = 0.15
}
