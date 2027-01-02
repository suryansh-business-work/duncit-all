import ActivityKit
import SwiftUI
import WidgetKit

// The countdown card on the lock screen and in the Dynamic Island. Its words come
// from the server in the reader's language; only the timer is drawn here, and it
// ticks by itself, with no push and no app running.

@main
struct CountdownWidgets: WidgetBundle {
  var body: some Widget { CountdownWidget() }
}

struct CountdownWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: CountdownAttributes.self) { context in
      LockScreenCard(context: context)
        .widgetURL(deepLink(context.attributes))
    } dynamicIsland: { context in
      // The island is always dark.
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) { TimerIcon(context: context) }
        DynamicIslandExpandedRegion(.trailing) {
          CountdownTimer(context: context, dark: true)
            .font(.title2.weight(.semibold))
        }
        DynamicIslandExpandedRegion(.bottom) { CardText(state: context.state) }
      } compactLeading: {
        TimerIcon(context: context)
      } compactTrailing: {
        CountdownTimer(context: context, dark: true)
          .frame(maxWidth: 64)
      } minimal: {
        TimerIcon(context: context)
      }
      .widgetURL(deepLink(context.attributes))
    }
  }
}

private struct LockScreenCard: View {
  @Environment(\.colorScheme) var colorScheme
  let context: ActivityViewContext<CountdownAttributes>

  var body: some View {
    HStack(alignment: .center, spacing: 12) {
      CardText(state: context.state)
      Spacer(minLength: 0)
      CountdownTimer(context: context, dark: colorScheme == .dark)
        .font(.title2.weight(.semibold))
        .frame(width: 96, alignment: .trailing)
    }
    .padding(16)
  }
}

private struct CardText: View {
  let state: CountdownAttributes.ContentState

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(state.title).font(.headline).lineLimit(2)
      Text(state.body).font(.subheadline).foregroundStyle(.secondary).lineLimit(3)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

private struct CountdownTimer: View {
  let context: ActivityViewContext<CountdownAttributes>
  let dark: Bool

  var body: some View {
    let end = Date(timeIntervalSince1970: context.state.until / 1000)
    Text(timerInterval: min(Date(), end)...end, countsDown: true)
      .monospacedDigit()
      .multilineTextAlignment(.trailing)
      .foregroundStyle(timerColor(context, dark: dark))
  }
}

private struct TimerIcon: View {
  let context: ActivityViewContext<CountdownAttributes>

  var body: some View {
    Image(systemName: "timer").foregroundStyle(timerColor(context, dark: true))
  }
}

/// Yellow, then red. The server marks the card stale at the turning point, which
/// is what makes iOS draw it again without a push.
private func timerColor(_ context: ActivityViewContext<CountdownAttributes>, dark: Bool) -> Color {
  let urgentAt = context.state.urgentAt
  let urgent = urgentAt > 0 && Date().timeIntervalSince1970 * 1000 >= urgentAt - 1000
  // The warning and error tokens (packages/theme/src/tokens.ts), as on Android.
  if urgent { return Color(hex: dark ? 0xF87171 : 0xC62828) }
  return Color(hex: dark ? 0xFBBF24 : 0xA14E06)
}

private func deepLink(_ attributes: CountdownAttributes) -> URL? {
  // Written into this widget's Info.plist from the app's own URL scheme.
  guard let scheme = Bundle.main.object(forInfoDictionaryKey: "DuncitScheme") as? String else {
    return nil
  }
  let path = attributes.link.drop(while: { $0 == "/" })
  return URL(string: "\(scheme)://\(path)")
}

extension Color {
  fileprivate init(hex: UInt32) {
    self.init(
      red: Double((hex >> 16) & 0xFF) / 255,
      green: Double((hex >> 8) & 0xFF) / 255,
      blue: Double(hex & 0xFF) / 255
    )
  }
}
