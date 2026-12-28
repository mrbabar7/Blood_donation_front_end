import AVFoundation
import CallKit
import Foundation
import PushKit
import Security
import WebRTC

/// The calls on this phone: a push or the app's own connection announces one, CallKit shows it,
/// and the backend is asked before anything is answered. All state is kept on the main thread.
final class CallCenter: NSObject, PKPushRegistryDelegate, CXProviderDelegate {
  static let shared = CallCenter()

  private(set) var token = ""
  /// Answered here, waiting for the app to start and take over.
  var answered: String?
  var listener: ((String, String) -> Void)?

  private var registry: PKPushRegistry?
  private let provider: CXProvider
  private let controller = CXCallController()
  private var ringing: (id: String, timer: Timer)?
  private var ongoing: String?
  /// Accept was pressed here and the server has not answered yet.
  private var accepting: String?
  private var connectedOnce = false

  private override init() {
    let settings = CXProviderConfiguration()
    settings.supportsVideo = false
    settings.maximumCallGroups = 1
    settings.maximumCallsPerCallGroup = 1
    settings.supportedHandleTypes = [.generic]
    settings.ringtoneSound = "ringtone.mp3"
    // The app has its own history, with the donor's request behind each call
    settings.includesCallsInRecents = false
    provider = CXProvider(configuration: settings)
    super.init()
    provider.setDelegate(self, queue: .main)
  }

  func start() {
    guard registry == nil else { return }
    let r = PKPushRegistry(queue: .main)
    r.delegate = self
    r.desiredPushTypes = [.voIP]
    registry = r
  }

  /// A call id is 24 hexadecimal digits, so the same call always has the same CallKit id.
  private func uuid(_ id: String) -> UUID {
    let hex = Array((id.lowercased().filter { $0.isHexDigit } + String(repeating: "0", count: 32)).prefix(32))
    let cut = [0..<8, 8..<12, 12..<16, 16..<20, 20..<32].map { String(hex[$0]) }
    return UUID(uuidString: cut.joined(separator: "-")) ?? UUID()
  }

  private func describe(_ name: String) -> CXCallUpdate {
    let update = CXCallUpdate()
    let shown = name.isEmpty ? (CallStore.urdu ? "کوئی" : "Someone") : name
    update.remoteHandle = CXHandle(type: .generic, value: shown)
    update.localizedCallerName = shown
    update.hasVideo = false
    update.supportsHolding = false
    update.supportsGrouping = false
    update.supportsUngrouping = false
    update.supportsDTMF = false
    return update
  }

  // MARK: pushes

  func pushRegistry(_ registry: PKPushRegistry, didUpdate credentials: PKPushCredentials, for type: PKPushType) {
    token = credentials.token.map { String(format: "%02x", $0) }.joined()
    listener?("token", "")
  }

  func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) { token = "" }

  func pushRegistry(_ registry: PKPushRegistry, didReceiveIncomingPushWith payload: PKPushPayload, for type: PKPushType, completion: @escaping () -> Void) {
    let data = payload.dictionaryPayload
    let id = data["callId"] as? String ?? ""
    let left = Double("\(data["ttlMs"] ?? "0")") ?? 0
    let mine = !CallStore.session.isEmpty && data["to"] as? String == CallStore.session
    if mine, !id.isEmpty, left > 0, !CallStore.isOver(id), ongoing == nil, ringing == nil || ringing?.id == id {
      incoming(id, data["callerName"] as? String ?? "", min(left, 60_000) / 1000, completion)
      return
    }
    // iOS stops an app that receives such a push and shows nothing: show it and end it at once
    let gone = UUID()
    provider.reportNewIncomingCall(with: gone, update: describe("")) { _ in
      self.provider.reportCall(with: gone, endedAt: nil, reason: .remoteEnded)
      completion()
    }
  }

  // MARK: an incoming call

  func incoming(_ id: String, _ name: String, _ seconds: Double, _ done: @escaping () -> Void = {}) {
    if CallStore.isOver(id) || ongoing != nil || seconds <= 0 { return done() }
    if let current = ringing {
      if current.id != id { return done() }
      // Every push must be reported, also a repeated one
      return provider.reportNewIncomingCall(with: uuid(id), update: describe(name)) { _ in done() }
    }
    let timer = Timer.scheduledTimer(withTimeInterval: seconds, repeats: false) { [weak self] _ in self?.stop(id, "expired") }
    ringing = (id, timer)
    provider.reportNewIncomingCall(with: uuid(id), update: describe(name)) { error in
      done()
      if error != nil { // Do Not Disturb or blocked: the call goes on ringing for the caller
        self.clear(id)
        return
      }
      CallApi.post("/calls/\(id)/ringing", tries: 1) { answer in
        let call = answer.body["call"] as? [String: Any]
        if call?["ringing"] as? Bool == false || [403, 404, 409].contains(answer.status) { self.stop(id, "over") }
      }
    }
  }

  private func clear(_ id: String) {
    guard ringing?.id == id else { return }
    ringing?.timer.invalidate()
    ringing = nil
  }

  /// Over, or answered on another phone.
  func stop(_ id: String, _ reason: String) {
    // The news that someone answered can arrive before the server's reply to this phone, which did
    if reason == "answered", accepting == id { return }
    CallStore.markOver(id)
    guard ringing?.id == id else { return }
    clear(id)
    let why: CXCallEndedReason = reason == "expired" ? .unanswered : (reason == "answered" || reason == "elsewhere") ? .answeredElsewhere : .remoteEnded
    provider.reportCall(with: uuid(id), endedAt: nil, reason: why)
  }

  // MARK: a call that is going on

  func startOngoing(_ id: String, _ name: String) {
    if ongoing == id { return }
    ongoing = id
    connectedOnce = false
    let start = CXStartCallAction(call: uuid(id), handle: CXHandle(type: .generic, value: name))
    controller.request(CXTransaction(action: start)) { [weak self] error in
      guard let self, error == nil else { return }
      self.provider.reportCall(with: self.uuid(id), updated: self.describe(name))
    }
  }

  func connected(_ id: String) {
    guard ongoing == id, !connectedOnce else { return }
    connectedOnce = true
    provider.reportOutgoingCall(with: uuid(id), connectedAt: nil)
  }

  func stopOngoing() {
    answered = nil
    guard let id = ongoing else { return }
    ongoing = nil
    provider.reportCall(with: uuid(id), endedAt: nil, reason: .remoteEnded)
  }

  func signOut() {
    if let id = ringing?.id { stop(id, "over") }
    CallStore.signOut()
  }

  // MARK: CallKit's buttons

  func provider(_ provider: CXProvider, perform action: CXAnswerCallAction) {
    guard let id = ringing?.id, uuid(id) == action.callUUID else { return action.fail() }
    // CallKit waits a few seconds for this answer, so there is one quick repeat at most
    accepting = id
    CallApi.post("/calls/\(id)/accept", tries: 2) { answer in
      self.accepting = nil
      // 401: no key on this phone. The app answers with its own login.
      guard (200..<300).contains(answer.status) || answer.status == 401 else {
        action.fail()
        self.stop(id, answer.body["code"] as? String == "ANSWERED_ELSEWHERE" ? "elsewhere" : "over")
        return
      }
      CallStore.markOver(id)
      self.clear(id)
      self.ongoing = id
      self.connectedOnce = true
      self.answered = id
      action.fulfill()
      self.listener?("answered", id)
      DispatchQueue.main.asyncAfter(deadline: .now() + 45) {
        // The app did not start: don't leave the caller waiting
        guard self.answered == id, self.ongoing == id else { return }
        CallApi.post("/calls/\(id)/end", tries: 3) { _ in }
        self.stopOngoing()
      }
    }
  }

  func provider(_ provider: CXProvider, perform action: CXEndCallAction) {
    if let id = ringing?.id, uuid(id) == action.callUUID {
      CallStore.markOver(id)
      clear(id)
      let work = UIApplication.shared.beginBackgroundTask()
      CallApi.post("/calls/\(id)/decline", tries: 3) { _ in UIApplication.shared.endBackgroundTask(work) }
    } else if let id = ongoing, uuid(id) == action.callUUID {
      ongoing = nil
      answered = nil
      listener?("hangup", id)
      // A support call has no such route and is ended by the app itself
      CallApi.post("/calls/\(id)/end", tries: 3) { _ in }
    }
    action.fulfill()
  }

  func provider(_ provider: CXProvider, perform action: CXStartCallAction) {
    provider.reportOutgoingCall(with: action.callUUID, startedConnectingAt: nil)
    action.fulfill()
  }

  func provider(_ provider: CXProvider, perform action: CXSetMutedCallAction) {
    if let id = ongoing { listener?(action.isMuted ? "muted" : "unmuted", id) }
    action.fulfill()
  }

  func provider(_ provider: CXProvider, didActivate session: AVAudioSession) { RTCAudioSession.sharedInstance().audioSessionDidActivate(session) }
  func provider(_ provider: CXProvider, didDeactivate session: AVAudioSession) { RTCAudioSession.sharedInstance().audioSessionDidDeactivate(session) }

  func providerDidReset(_ provider: CXProvider) {
    if let id = ringing?.id { clear(id) }
    if let id = ongoing { listener?("hangup", id) }
    ongoing = nil
    answered = nil
  }
}

/// The few backend routes that must work before the app's JavaScript runs. The backend decides everything.
enum CallApi {
  struct Answer { let status: Int; let body: [String: Any] }

  /// `status` 0: the server was not reached. `done` runs on the main thread.
  static func post(_ path: String, tries: Int, _ done: @escaping (Answer) -> Void) {
    guard let key = CallStore.key, let url = URL(string: CallStore.api + path) else { return done(Answer(status: 401, body: [:])) }
    var request = URLRequest(url: url, timeoutInterval: 4)
    request.httpMethod = "POST"
    request.httpBody = Data("{}".utf8)
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue(key, forHTTPHeaderField: "X-Call-Key")
    URLSession.shared.dataTask(with: request) { data, response, _ in
      let status = (response as? HTTPURLResponse)?.statusCode ?? 0
      let body = data.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } ?? [:]
      DispatchQueue.main.async {
        if status == 0 || status == 429 || status >= 500, tries > 1 {
          DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { post(path, tries: tries - 1, done) }
        } else {
          done(Answer(status: status, body: body))
        }
      }
    }.resume()
  }
}

/// What a call needs while the app's JavaScript is not running. The key is in the keychain of this phone only.
enum CallStore {
  private static let prefs = UserDefaults.standard
  private static let item: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "incoming-calls", kSecAttrAccount as String: "key"]

  static var api: String {
    get { prefs.string(forKey: "calls.api") ?? "" }
    set { prefs.set(newValue.hasSuffix("/") ? String(newValue.dropLast()) : newValue, forKey: "calls.api") }
  }
  static var urdu: Bool {
    get { prefs.bool(forKey: "calls.urdu") }
    set { prefs.set(newValue, forKey: "calls.urdu") }
  }
  static var session: String { prefs.string(forKey: "calls.session") ?? "" }

  static var key: String? {
    var query = item
    query[kSecReturnData as String] = true
    var found: AnyObject?
    // The keychain outlives a deleted app, the session does not
    guard !session.isEmpty, SecItemCopyMatching(query as CFDictionary, &found) == errSecSuccess, let data = found as? Data else { return nil }
    return String(data: data, encoding: .utf8)
  }

  static func signIn(_ session: String, _ key: String) -> Bool {
    SecItemDelete(item as CFDictionary)
    var query = item
    query[kSecValueData as String] = Data(key.utf8)
    query[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    guard SecItemAdd(query as CFDictionary, nil) == errSecSuccess else { return false }
    prefs.set(session, forKey: "calls.session")
    return true
  }

  static func signOut() {
    SecItemDelete(item as CFDictionary)
    prefs.removeObject(forKey: "calls.session")
    prefs.removeObject(forKey: "calls.over")
  }

  static func isOver(_ id: String) -> Bool { over.contains(id) }
  static func markOver(_ id: String) { if !isOver(id) { prefs.set(Array((over + [id]).suffix(30)), forKey: "calls.over") } }
  private static var over: [String] { prefs.stringArray(forKey: "calls.over") ?? [] }
}
