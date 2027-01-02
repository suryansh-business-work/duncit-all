import ActivityKit
import Foundation

/// The cards this app shows, and what the server is told about them. A card is
/// started by a push, so this is native: the phone may be locked, with no
/// JavaScript running, when one appears.
@available(iOS 17.2, *)
@MainActor
enum CountdownCards {
  private static let endpointKey = "duncit.countdown.endpoint"
  private static let startTokenKey = "duncit.countdown.startToken"
  private static var followed = Set<String>()
  private static var observing = false

  static func observe() {
    guard !observing else { return }
    observing = true
    Task {
      for await data in Activity<CountdownAttributes>.pushToStartTokenUpdates {
        UserDefaults.standard.set(hex(data), forKey: startTokenKey)
      }
    }
    Task {
      for await activity in Activity<CountdownAttributes>.activityUpdates {
        follow(activity)
      }
    }
    Activity<CountdownAttributes>.activities.forEach { follow($0) }
  }

  /// This iPhone's push-to-start token, or nil while iOS has not handed one over.
  static func startToken(reportingTo endpoint: String) async -> String? {
    UserDefaults.standard.set(endpoint, forKey: endpointKey)
    observe()
    // On a first launch iOS can take a moment.
    for _ in 0..<10 {
      if let data = Activity<CountdownAttributes>.pushToStartToken { return hex(data) }
      if let saved = UserDefaults.standard.string(forKey: startTokenKey) { return saved }
      try? await Task.sleep(nanoseconds: 300_000_000)
    }
    return nil
  }

  private static func follow(_ activity: Activity<CountdownAttributes>) {
    guard followed.insert(activity.id).inserted else { return }
    endOlder(than: activity)
    Task {
      if let data = activity.pushToken {
        await report(ticket: activity.attributes.ticket, token: hex(data))
      }
      for await data in activity.pushTokenUpdates {
        await report(ticket: activity.attributes.ticket, token: hex(data))
      }
    }
  }

  /// One card per thing counting down: a newer one takes the older ones with it.
  private static func endOlder(than newest: Activity<CountdownAttributes>) {
    for other in Activity<CountdownAttributes>.activities
    where other.id != newest.id && other.attributes.key == newest.attributes.key
      && other.attributes.sentAt < newest.attributes.sentAt {
      Task { await other.end(nil, dismissalPolicy: .immediate) }
    }
  }

  /// Without this token the server cannot change or end the card.
  private static func report(ticket: String, token: String) async {
    guard let endpoint = UserDefaults.standard.string(forKey: endpointKey),
      let url = URL(string: endpoint)
    else { return }
    var request = URLRequest(url: url)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    let query =
      "mutation RegisterLiveActivity($ticket: String!, $activityToken: String!) "
      + "{ registerLiveActivity(ticket: $ticket, activityToken: $activityToken) }"
    let body: [String: Any] = [
      "query": query,
      "variables": ["ticket": ticket, "activityToken": token],
    ]
    do {
      request.httpBody = try JSONSerialization.data(withJSONObject: body)
      _ = try await URLSession.shared.data(for: request)
    } catch {
      // Tried again at the next launch, which follows every card still up.
      NSLog("Duncit countdown card token not reported: %@", error.localizedDescription)
    }
  }

  private static func hex(_ data: Data) -> String {
    data.map { String(format: "%02x", $0) }.joined()
  }
}
