import ExpoModulesCore
import UIKit

/// Watches for cards from launch: a push that starts one also wakes the app, and
/// the card's token has to be reported then.
public class CountdownAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    if #available(iOS 17.2, *) {
      Task { @MainActor in CountdownCards.observe() }
    }
    return true
  }
}
