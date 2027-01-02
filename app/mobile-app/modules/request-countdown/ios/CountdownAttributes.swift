import ActivityKit
import Foundation

/// What a countdown card says. Compiled into the app and into its widget
/// (scripts/add-live-activity-target.rb copies it), and written by the server as
/// the Live Activity's `attributes` and `content-state` (push.liveActivity.ts):
/// the three must keep the same names.
@available(iOS 16.2, *)
struct CountdownAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var title: String
    var body: String
    /// Epoch milliseconds.
    var until: Double
    /// Epoch milliseconds from which the timer is red; 0 for never.
    var urgentAt: Double
  }

  var key: String
  /// In-app path a tap opens.
  var link: String
  /// Shown back to the server with the card's own push token.
  var ticket: String
  var sentAt: Double
}
