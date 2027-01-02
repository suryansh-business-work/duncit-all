import ActivityKit
import ExpoModulesCore

public class RequestCountdownModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RequestCountdown")

    // The push-to-start token; null below iOS 17.2, with Live Activities off, or
    // in a build without the widget (its Info.plist then does not allow them).
    AsyncFunction("startToken") { (endpoint: String, promise: Promise) in
      guard #available(iOS 17.2, *), ActivityAuthorizationInfo().areActivitiesEnabled else {
        promise.resolve(nil)
        return
      }
      Task { @MainActor in
        promise.resolve(await CountdownCards.startToken(reportingTo: endpoint))
      }
    }
  }
}
