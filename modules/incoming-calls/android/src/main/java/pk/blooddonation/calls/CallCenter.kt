package pk.blooddonation.calls

import android.app.Activity
import android.app.Application
import android.app.KeyguardManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.WindowManager
import java.lang.ref.WeakReference
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executor
import java.util.concurrent.Executors

internal class RingingCall(val id: String, val name: String, private val until: Long) {
  var picture: Bitmap? = null
  /** The notification is up, and it makes the sound. */
  var notified = false
  /** The volume key was pressed: it goes on without sound. */
  var silenced = false
  fun remainingMs() = maxOf(1, until - SystemClock.elapsedRealtime())
}

/**
 * The incoming call on this phone, whichever way it was announced: a push while the app is
 * closed, the app's own connection, or both. One call rings once, in one place:
 *  - app on screen: the call screen opens over it;
 *  - otherwise: the notification, which Android turns into the call screen on a locked phone.
 * All state is kept on the main thread.
 */
internal object CallCenter {
  var ringing: RingingCall? = null
    private set
  /** Answered here, waiting for the app to start and take over. */
  var answered: String? = null
  /** The app was opened from a notification: "history". */
  var opened: String? = null
  var screen: WeakReference<IncomingCallActivity>? = null
  /** The app's JavaScript, while it runs. */
  var listener: ((event: String, callId: String) -> Unit)? = null

  /** Accept was pressed here and the server has not answered yet. */
  private var accepting: String? = null
  private val checking = mutableSetOf<String>()
  internal var io: Executor = Executors.newCachedThreadPool()
  internal val main = Handler(Looper.getMainLooper())
  private val expire = Runnable { ringing?.let { stop(it.id, "expired") } }
  private lateinit var app: Context

  fun use(context: Context) {
    if (!::app.isInitialized) app = context.applicationContext
  }
  private fun notifications() = CallNotifications(app)

  // ---- an incoming call ------------------------------------------------------------------------

  /** `done` runs once it is decided whether to ring. */
  fun incoming(context: Context, id: String, name: String, photo: String, remainingMs: Long, done: () -> Unit = {}) = main.post {
    use(context)
    if (CallStore(app).isOver(id) || ringing?.id == id || !checking.add(id) || OngoingCallService.call != null || remainingMs <= 0) {
      done()
      return@post
    }
    val receivedAt = SystemClock.elapsedRealtime()
    io.execute {
      // The push or socket message only says that there may be a call. The server knows. When it can't
      // be reached the phone rings for the time it was given: answering asks the server again anyway.
      val api = CallApi(app)
      val answer = if (api.ready) api.ringing(id) else null
      val call = answer?.call
      main.post {
        checking.remove(id)
        val refused = answer != null && (answer.status in 400..499) && !answer.retry && answer.status != 401
        if (call?.optBoolean("ringing") == false || refused) CallStore(app).markOver(id)
        else if (!CallStore(app).isOver(id) && ringing == null) {
          val peer = call?.optJSONObject("peer")
          val left = call?.optLong("remainingMs") ?: (receivedAt + remainingMs - SystemClock.elapsedRealtime())
          if (left > 0) ring(RingingCall(id, peer?.optString("name").orEmpty().ifEmpty { name }, SystemClock.elapsedRealtime() + left), peer?.optString("photo").orEmpty().ifEmpty { photo })
        }
        done()
      }
    }
  }

  private fun ring(call: RingingCall, photo: String) {
    ringing = call
    main.removeCallbacks(expire)
    main.postDelayed(expire, call.remainingMs())
    if (AppVisibility.visible) app.startActivity(IncomingCallActivity.intent(app, ACTION_SHOW, call.id))
    else notifyRinging()
    if (photo.startsWith("https://")) io.execute {
      val picture = download(photo) ?: return@execute
      main.post {
        if (ringing !== call) return@post
        call.picture = picture
        screen?.get()?.show(call)
      }
    }
  }

  /** Also when the person leaves the call screen without deciding: the call goes on ringing. */
  fun notifyRinging() {
    val call = ringing ?: return
    call.notified = true
    notifications().showIncoming(call)
  }

  /** Volume key: quiet, but still there to answer. */
  fun silence() {
    val call = ringing ?: return
    call.silenced = true
    if (call.notified) { notifications().cancelIncoming(); call.notified = false }
  }

  /** The call stops ringing here: over, answered on another phone, or decided on this one. */
  fun stop(id: String, reason: String) {
    // The news that someone answered can arrive before the server's reply to this phone, which did
    if (reason == "answered" && accepting == id) return
    CallStore(app).markOver(id)
    if (ringing?.id != id) return
    ringing = null
    main.removeCallbacks(expire)
    notifications().cancelIncoming()
    screen?.get()?.over(id, reason)
  }

  /** A push says the call is over. It may have been answered here, with the app asleep since. */
  fun cancelled(context: Context, id: String, reason: String) = main.post {
    use(context)
    stop(id, reason)
    if (OngoingCallService.call?.id == id) {
      listener?.invoke("over", id)
      if (OngoingCallService.call?.claimed != true) finished()
    }
  }

  // ---- the decision ----------------------------------------------------------------------------

  fun reject(context: Context, id: String, done: () -> Unit = {}) = main.post {
    use(context)
    stop(id, "rejected")
    io.execute {
      CallApi(app).decline(id)
      main.post(done)
    }
  }

  /** "answered" (the app takes over), "offline", or why it is too late. Called on the main thread. */
  fun answer(id: String, result: (String) -> Unit) {
    val call = ringing?.takeIf { it.id == id } ?: return result("over")
    notifications().cancelIncoming()
    call.notified = false
    call.silenced = true
    accepting = id
    io.execute {
      val api = CallApi(app)
      val answer = if (api.ready) api.accept(id) else null
      main.post {
        accepting = null
        when {
          answer?.ok == true -> takeOver(call)
          // No key on this phone (or a new one is due): the app answers with its own login
          answer == null || answer.status == 401 -> takeOver(call)
          answer.retry -> return@post result(if (ringing?.id == id) "offline" else "over")
          else -> {
            stop(id, "over")
            return@post result(if (answer.body.optString("code") == "ANSWERED_ELSEWHERE") "elsewhere" else "over")
          }
        }
        result("answered")
      }
    }
  }

  private fun takeOver(call: RingingCall) {
    ringing = null
    main.removeCallbacks(expire)
    CallStore(app).markOver(call.id)
    answered = call.id
    OngoingCallService.start(app, OngoingCall(call.id, call.name, false, call.picture))
    app.startActivity(CallNotifications.appIntent(app, "call"))
    listener?.invoke("answered", call.id)
  }

  /** Hang up in the notification. */
  fun hangUp(context: Context, id: String, support: Boolean, done: () -> Unit) = main.post {
    use(context)
    listener?.invoke("hangup", id)
    if (OngoingCallService.call?.id == id) finished()
    if (support) return@post done()
    io.execute {
      CallApi(app).end(id)
      main.post(done)
    }
  }

  /** The call is over: its notification goes, and the app no longer shows over the lock screen. */
  fun finished() {
    answered = null
    OngoingCallService.stop(app)
    AppVisibility.release()
  }

  fun signOut(context: Context) = main.post {
    use(context)
    ringing?.let { stop(it.id, "over") }
    notifications().cancelMissed(0)
    CallStore(app).signOut()
  }

  private fun download(url: String): Bitmap? = try {
    val http = (URL(url).openConnection() as HttpURLConnection).apply { connectTimeout = 4000; readTimeout = 4000 }
    try {
      val bytes = http.inputStream.use { it.readBytes() }
      val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeByteArray(bytes, 0, bytes.size, size)
      BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = maxOf(1, minOf(size.outWidth, size.outHeight) / 384) })
    } finally {
      http.disconnect()
    }
  } catch (e: Exception) {
    null
  }
}

/** Whether the app is on screen, and showing it over the lock screen during a call only. */
internal object AppVisibility : Application.ActivityLifecycleCallbacks {
  private var started = 0
  private var main: WeakReference<Activity>? = null
  val visible get() = started > 0

  /** The app's own activity. During a call it may show over the lock screen, never otherwise. */
  fun use(activity: Activity) {
    main = WeakReference(activity)
    overLock(activity, CallCenter.answered != null || OngoingCallService.call != null)
  }

  fun release() {
    val activity = main?.get() ?: return
    val locked = isLocked(activity)
    overLock(activity, false)
    if (locked) activity.moveTaskToBack(true)
  }

  fun isLocked(context: Context) = (context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isKeyguardLocked

  @Suppress("DEPRECATION")
  private fun overLock(activity: Activity, on: Boolean) {
    if (Build.VERSION.SDK_INT >= 27) {
      activity.setShowWhenLocked(on)
      activity.setTurnScreenOn(on)
    } else {
      val flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
      if (on) activity.window.addFlags(flags) else activity.window.clearFlags(flags)
    }
  }

  override fun onActivityStarted(activity: Activity) { started += 1 }
  override fun onActivityStopped(activity: Activity) { started = maxOf(0, started - 1) }
  override fun onActivityCreated(activity: Activity, state: Bundle?) {}
  override fun onActivityResumed(activity: Activity) {}
  override fun onActivityPaused(activity: Activity) {}
  override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) {}
  override fun onActivityDestroyed(activity: Activity) {}
}
