package pk.blooddonation.chats

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import java.util.concurrent.Executor
import java.util.concurrent.Executors
import org.json.JSONObject
import pk.blooddonation.calls.AppVisibility
import pk.blooddonation.calls.CallApi
import pk.blooddonation.calls.CallCenter
import pk.blooddonation.calls.CallStore
import pk.blooddonation.calls.Pictures
import pk.blooddonation.calls.finisher

/** What this phone knows about each conversation, so that late, repeated and unordered pushes do no harm. */
internal class ChatStore(context: Context) {
  /** `seq`, `at`: the newest push handled. `readAt`: read here up to this message. */
  class Known(val seq: Long = 0, val at: Long = 0, val readAt: Long = 0)

  private val prefs = context.applicationContext.getSharedPreferences("chat_notifications", Context.MODE_PRIVATE)

  fun known(key: String): Known = prefs.getString(key, null)?.split(",")?.mapNotNull(String::toLongOrNull)?.takeIf { it.size == 3 }
    ?.let { Known(it[0], it[1], it[2]) } ?: Known()

  fun remember(key: String, k: Known) {
    val all = prefs.all.filterKeys(ChatPush.KEY::matches)
    prefs.edit().apply {
      if (key !in all && all.size >= KEEP) all.keys.minByOrNull { known(it).run { maxOf(seq, readAt) } }?.let(::remove)
      putString(key, "${k.seq},${k.at},${k.readAt}")
    }.apply()
  }

  /** Server time of the last complete list. */
  var syncedAt: Long
    get() = prefs.getLong("syncedAt", 0)
    set(v) = prefs.edit().putLong("syncedAt", v).apply()
  /** The last notification that was opened. Android can hand the same tap to the app again after it was closed. */
  var tap: String
    get() = prefs.getString("tap", "").orEmpty()
    set(v) = prefs.edit().putString("tap", v).apply()

  fun clear() { val last = tap; prefs.edit().clear().putString("tap", last).apply() }

  private companion object { const val KEEP = 200 }
}

/**
 * Chat notifications, drawn by the app's native part alone: they come the same way whether the app
 * is open, in the background or closed, and its JavaScript is never waited for. The server has the
 * truth. A push that was on its way for long (the phone was offline) is not shown as it is: the
 * phone asks once for the unread conversations as they are now, and shows those. One change at a
 * time, in the order of arrival.
 */
internal object ChatCenter {
  /** The app's JavaScript, while it runs: a notification was opened. */
  var listener: (() -> Unit)? = null
  /** The conversation that was opened from a notification, "" for the list, null for none. */
  @Volatile private var opened: String? = null
  /** From the app: the conversation on its screen, and whether it shows its own message banner. */
  @Volatile private var active = ""
  @Volatile private var banner = false
  internal var soundAt = 0L
  internal var turn: Executor = Executors.newSingleThreadExecutor()

  private fun inTurn(done: () -> Unit = {}, job: () -> Unit) = turn.execute {
    try { job() } catch (e: Exception) { android.util.Log.w("ChatNotifications", "failed", e) } finally { done() }
  }

  // ---- pushes ----------------------------------------------------------------------------------

  fun received(context: Context, push: ChatPush, session: String, sentAt: Long, done: () -> Unit) = inTurn(done) {
    val calls = CallStore(context)
    val store = ChatStore(context)
    // Signed out meanwhile, a repeated or overtaken push, or one that the last list already covers
    if (calls.session != session || push.seq <= store.known(push.key).seq || push.seq < store.syncedAt - MARGIN_MS) return@inTurn
    if (calls.ageOf(sentAt) !in -LATE_MS..LATE_MS && sync(context)) return@inTurn
    delivered(context, push.key)
    draw(context, push, inApp = banner)
  }

  /** Read on another device, or nothing is unread there any more. */
  fun readElsewhere(context: Context, key: String, seq: Long, done: () -> Unit) = inTurn(done) {
    val store = ChatStore(context)
    val k = store.known(key)
    if (seq <= k.seq) return@inTurn
    store.remember(key, ChatStore.Known(seq, k.at, k.readAt))
    ChatNotifications(context).cancel(listOf(key))
  }

  /** Google dropped pushes that waited too long, and only says so. */
  fun missedSome(context: Context, done: () -> Unit) = inTurn(done) { sync(context) }

  private fun draw(context: Context, push: ChatPush, inApp: Boolean, mayAlert: Boolean = push.alert): Boolean {
    val store = ChatStore(context)
    val k = store.known(push.key)
    store.remember(push.key, ChatStore.Known(push.seq, maxOf(push.at, k.at), k.readAt))
    if (push.at <= k.readAt) return false
    // The app shows it itself
    if (AppVisibility.visible && (inApp || active == push.key)) return false
    val now = SystemClock.elapsedRealtime()
    // Not for a message that was announced before (one after it was deleted), and not over a ringing call
    val alert = mayAlert && push.at > k.at && CallCenter.ringing == null && (soundAt == 0L || now - soundAt >= QUIET_MS)
    if (alert) soundAt = now
    ChatNotifications(context).show(push, alert)
    if (push.photo.isNotEmpty() && Pictures.stored(context, push.photo) == null) CallCenter.io.execute {
      if (Pictures.load(context, push.photo) != null) inTurn {
        if (ChatNotifications(context).shown().any { it.key == push.key && it.seq == push.seq }) ChatNotifications(context).show(push, alert = false)
      }
    }
    return alert
  }

  /** Shows the unread conversations as the server has them now. False when it could not be asked. */
  private fun sync(context: Context): Boolean {
    val api = CallApi(context)
    if (!api.ready) return false
    val answer = api.chats()
    // This phone is signed out there: nothing may stay
    if (answer.status == 401 || answer.status == 403) { wipe(context); return true }
    val list = answer.body.optJSONArray("items")
    if (!answer.ok || list == null) return false
    val at = answer.body.optLong("at")
    val store = ChatStore(context)
    val notifications = ChatNotifications(context)
    val items = List(list.length()) { list.optJSONObject(it) ?: JSONObject() }.mapNotNull(ChatPush::parse)
    val shown = notifications.shown()
    // The server lists the newest only when there are many. One that is newer than the list stays.
    val old = shown.filter { s -> items.none { it.key == s.key } && s.seq < at - MARGIN_MS }
    if (items.size < LIST_MAX) notifications.cancel(old.map { it.key })
    var alerted = false
    // Oldest first, so that the newest ends on top. All of them together make one sound.
    for (push in items.asReversed()) {
      val k = store.known(push.key)
      // Seen before and swiped away: not again
      if (push.at <= k.at && shown.none { it.key == push.key }) continue
      if (draw(context, push, inApp = false, mayAlert = !alerted)) alerted = true
    }
    store.syncedAt = maxOf(store.syncedAt, at)
    return true
  }

  private fun delivered(context: Context, key: String) = CallCenter.io.execute { CallApi(context).run { if (ready) chatDelivered(key) } }

  // ---- the app ---------------------------------------------------------------------------------

  fun screen(activeKey: String, bannerLive: Boolean) { active = activeKey; banner = bannerLive }

  /** Read here, up to the message of this time. */
  fun read(context: Context, key: String, at: Long) = inTurn {
    val store = ChatStore(context)
    val k = store.known(key)
    if (at > k.readAt) store.remember(key, ChatStore.Known(k.seq, k.at, at))
    val n = ChatNotifications(context)
    n.cancel(n.shown().filter { it.key == key && it.at <= at }.map { it.key })
  }

  /** No longer unread, unless a notification is newer than what the app looked at. */
  fun drop(context: Context, old: Map<String, Long>) = inTurn {
    val n = ChatNotifications(context)
    n.cancel(n.shown().filter { s -> old[s.key]?.let { s.seq <= it } == true }.map { it.key })
  }

  /** Signed out: this account's conversations leave the phone. */
  fun clear(context: Context) = inTurn { wipe(context) }

  private fun wipe(context: Context) {
    val n = ChatNotifications(context)
    n.cancel(n.shown().map { it.key })
    ChatStore(context).clear()
  }

  // ---- taps ------------------------------------------------------------------------------------

  /** The app was opened from a notification. On the main thread. */
  fun tapped(context: Context, what: String, key: String, seq: Long) {
    if (what == "chat" && !ChatPush.KEY.matches(key)) return
    val store = ChatStore(context)
    val tap = "$what:$key:$seq"
    if (seq > 0 && store.tap == tap) return
    store.tap = tap
    opened = if (what == "chat") key else ""
    inTurn { ChatNotifications(context).summary(gone = listOf(key)) }
    listener?.invoke()
  }

  fun takeOpened(): String? = opened.also { opened = null }

  /** One conversation swiped away: the total changes. */
  fun dismissed(context: Context, done: () -> Unit) = inTurn(done) { ChatNotifications(context).summary() }

  private const val LATE_MS = 10_000L
  /** A push and a list made at the same moment may not know of each other. */
  private const val MARGIN_MS = 3_000L
  private const val QUIET_MS = 3_000L
  private const val LIST_MAX = 30
}

/** Chat pushes from Google's push service. See CallPushReceiver. */
class ChatPushReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val session = CallStore(context).session
    if (session.isEmpty()) return
    if (intent.getStringExtra("message_type") == "deleted_messages") return ChatCenter.missedSome(context, finisher(LIMIT_MS))
    if (intent.getStringExtra("to") != session) return
    when (intent.getStringExtra("type")) {
      "chat_v2" -> ChatPush.parse(intent::getStringExtra)?.let {
        ChatCenter.received(context, it, session, intent.getStringExtra("sentAt")?.toLongOrNull() ?: 0, finisher(LIMIT_MS))
      }
      "chat_read" -> {
        val key = intent.getStringExtra("key").orEmpty()
        val seq = intent.getStringExtra("seq")?.toLongOrNull() ?: return
        if (ChatPush.KEY.matches(key)) ChatCenter.readElsewhere(context, key, seq, finisher(LIMIT_MS))
      }
    }
  }

  // Android hands over the next push, which may be a call, after this one
  private companion object { const val LIMIT_MS = 4000L }
}

class ChatDismissedReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) = ChatCenter.dismissed(context, finisher(4000))
}
