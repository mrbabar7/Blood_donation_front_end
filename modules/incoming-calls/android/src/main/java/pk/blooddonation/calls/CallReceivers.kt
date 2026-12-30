package pk.blooddonation.calls

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Call pushes from Google's push service. Android starts the app's process for this even when the
 * app is closed, and nothing here waits for its JavaScript. (A phone on which the owner pressed
 * "Force stop" gets no pushes at all until the app is opened again: that is Android's rule.)
 */
class CallPushReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val type = intent.getStringExtra("type") ?: return
    if (type !in TYPES) return
    val store = CallStore(context)
    // A push for an account that has signed out of this phone meanwhile
    if (store.session.isEmpty() || intent.getStringExtra("to") != store.session) return
    val id = intent.getStringExtra("callId").orEmpty()
    when (type) {
      "INCOMING_CALL" -> if (ID.matches(id)) {
        val done = finisher(8000)
        CallCenter.incoming(context, id, intent.getStringExtra("callerName").orEmpty(), intent.getStringExtra("photo").orEmpty(),
          intent.getStringExtra("ttlMs")?.toLongOrNull()?.coerceIn(0, 60_000) ?: 0, intent.getStringExtra("sentAt")?.toLongOrNull() ?: 1, done)
      }
      "CALL_CANCELLED" -> if (ID.matches(id)) CallCenter.cancelled(context, id, intent.getStringExtra("reason").orEmpty())
      "MISSED_CALLS" -> CallNotifications(context).showMissed(
        intent.getStringExtra("total")?.toIntOrNull() ?: 0, intent.getStringExtra("callers").orEmpty(),
        intent.getStringExtra("more")?.toIntOrNull() ?: 0, intent.getStringExtra("at")?.toLongOrNull() ?: 0,
      )
    }
  }

  private companion object {
    val TYPES = setOf("INCOMING_CALL", "CALL_CANCELLED", "MISSED_CALLS")
    val ID = Regex("[a-f0-9]{24}")
  }
}

/** Buttons that must work without opening the app. */
class CallActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getStringExtra(EXTRA_CALL).orEmpty()
    when (intent.action) {
      ACTION_REJECT -> CallCenter.reject(context, id, finisher(9000))
      ACTION_HANG_UP -> CallCenter.hangUp(context, id, intent.getBooleanExtra(EXTRA_SUPPORT, false), finisher(9000))
      ACTION_MISSED_SEEN -> {
        val at = intent.getLongExtra(EXTRA_AT, 0)
        val done = finisher(9000)
        CallCenter.io.execute {
          CallApi(context).missedSeen(at)
          done()
        }
      }
    }
  }
}

/** Keeps the process awake until the returned function runs, or for as long as Android allows. */
internal fun BroadcastReceiver.finisher(limitMs: Long): () -> Unit {
  val pending: BroadcastReceiver.PendingResult? = goAsync()
  val open = AtomicBoolean(true)
  val finish = { if (open.getAndSet(false)) pending?.finish() }
  CallCenter.main.postDelayed({ finish() }, limitMs)
  return { finish() }
}
