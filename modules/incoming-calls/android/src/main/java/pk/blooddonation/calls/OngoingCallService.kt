package pk.blooddonation.calls

import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log

/** `claimed`: the app itself runs the call now. `since`: clock time at which the audio connected, or 0. */
internal class OngoingCall(val id: String, val name: String, val support: Boolean, val picture: Bitmap? = null, var claimed: Boolean = false, var since: Long = 0)

/**
 * Runs for as long as a call lasts. Android keeps the microphone, the network and the process of
 * an app in the background only with such a service, and shows its notification with End call.
 */
class OngoingCallService : Service() {
  private var awake: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val current = call
    if (current == null) {
      stopSelf()
      return START_NOT_STICKY
    }
    try {
      val n = CallNotifications(this).ongoing(current)
      if (Build.VERSION.SDK_INT >= 30) startForeground(CallNotifications.ONGOING_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
      else startForeground(CallNotifications.ONGOING_ID, n)
      if (awake == null) awake = (getSystemService(Context.POWER_SERVICE) as PowerManager)
        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "calls:ongoing").apply { setReferenceCounted(false); acquire(MAX_MS) }
    } catch (e: RuntimeException) {
      // The call itself goes on; it is only not protected in the background
      Log.w("IncomingCalls", "call service not started", e)
      stopSelf()
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    awake?.takeIf { it.isHeld }?.release()
    awake = null
  }

  internal companion object {
    var call: OngoingCall? = null
      private set
    private const val MAX_MS = 4 * 3600 * 1000L
    /** The app did not start after Accept (it was closed at once, or failed): don't leave the caller waiting. */
    private const val CLAIM_MS = 45_000L
    private var unclaimed: Runnable? = null

    /** Called while the app or the incoming call screen is visible, which Android requires for the microphone. */
    fun start(context: Context, next: OngoingCall) {
      call = next
      unclaimed?.let(CallCenter.main::removeCallbacks)
      unclaimed = null
      if (!next.claimed) unclaimed = Runnable {
        if (call === next && !next.claimed) CallCenter.hangUp(context, next.id, next.support) {}
      }.also { CallCenter.main.postDelayed(it, CLAIM_MS) }
      try {
        context.startService(Intent(context, OngoingCallService::class.java))
      } catch (e: RuntimeException) {
        Log.w("IncomingCalls", "call service not allowed", e)
      }
    }

    fun replace(next: OngoingCall) { call = next }

    fun update(context: Context) {
      val now = call ?: return
      (context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(CallNotifications.ONGOING_ID, CallNotifications(context).ongoing(now))
    }

    fun stop(context: Context) {
      call = null
      context.stopService(Intent(context, OngoingCallService::class.java))
    }
  }
}
