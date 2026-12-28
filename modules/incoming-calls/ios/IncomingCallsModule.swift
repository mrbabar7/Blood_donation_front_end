import ExpoModulesCore
import UIKit

/// PushKit must be ready before iOS delivers the push that started the app.
public class IncomingCallsAppDelegate: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    CallCenter.shared.start()
    return true
  }
}

/// The JavaScript side is modules/incoming-calls/index.ts. iOS draws the incoming call itself (CallKit).
public class IncomingCallsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("IncomingCalls")
    Events("onCall")

    OnCreate {
      CallCenter.shared.listener = { [weak self] event, id in self?.sendEvent("onCall", ["event": event, "callId": id]) }
    }
    OnDestroy { CallCenter.shared.listener = nil }

    Function("configure") { (api: String, urdu: Bool, _: Bool) in
      CallStore.api = api
      CallStore.urdu = urdu
    }
    Function("session") { CallStore.key == nil ? "" : CallStore.session }
    Function("signIn") { (session: String, key: String) in CallStore.signIn(session, key) }
    Function("signOut") { DispatchQueue.main.async { CallCenter.shared.signOut() } }
    Function("voipToken") { CallCenter.shared.token }

    Function("showIncoming") { (id: String, name: String, _: String, remainingMs: Double) in
      DispatchQueue.main.async { CallCenter.shared.incoming(id, name, remainingMs / 1000) }
    }
    Function("endIncoming") { (id: String, reason: String) in DispatchQueue.main.async { CallCenter.shared.stop(id, reason) } }
    Function("takeAnswered") { () -> String? in
      defer { CallCenter.shared.answered = nil }
      return CallCenter.shared.answered
    }
    Function("takeOpened") { () -> String? in nil }

    Function("startOngoing") { (id: String, name: String, _: Bool) in DispatchQueue.main.async { CallCenter.shared.startOngoing(id, name) } }
    Function("updateOngoing") { (id: String, _: String, _: Double) in DispatchQueue.main.async { CallCenter.shared.connected(id) } }
    Function("stopOngoing") { DispatchQueue.main.async { CallCenter.shared.stopOngoing() } }

    Function("isLocked") { false }
    Function("toBack") { false }
  }
}
