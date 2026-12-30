package pk.blooddonation.calls

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Person
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.drawable.Icon
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray

internal const val EXTRA_CALL = "pk.blooddonation.calls.CALL"
internal const val EXTRA_OPEN = "pk.blooddonation.calls.OPEN"
internal const val EXTRA_AT = "pk.blooddonation.calls.AT"
internal const val EXTRA_SUPPORT = "pk.blooddonation.calls.SUPPORT"
internal const val ACTION_SHOW = "pk.blooddonation.calls.SHOW"
internal const val ACTION_ANSWER = "pk.blooddonation.calls.ANSWER"
internal const val ACTION_REJECT = "pk.blooddonation.calls.REJECT"
internal const val ACTION_HANG_UP = "pk.blooddonation.calls.HANG_UP"
internal const val ACTION_MISSED_SEEN = "pk.blooddonation.calls.MISSED_SEEN"

/** Everything calls show in the notification area. */
internal class CallNotifications(private val context: Context) {
  private val store = CallStore(context)
  private val text = CallText(store.urdu)
  private val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  private val ringtone: Uri = Uri.parse("android.resource://${context.packageName}/raw/ringtone")
  private val icon: Int
    get() = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
      .takeIf { it != 0 } ?: android.R.drawable.stat_sys_phone_call

  fun createChannels() {
    if (Build.VERSION.SDK_INT < 26) return
    val ring = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
    manager.createNotificationChannels(
      listOf(
        NotificationChannel(INCOMING, text.channelIncoming, NotificationManager.IMPORTANCE_HIGH).apply {
          setSound(ringtone, ring)
          enableVibration(true)
          vibrationPattern = VIBRATION
          enableLights(true)
          setShowBadge(false)
        },
        NotificationChannel(ONGOING, text.channelOngoing, NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) },
        NotificationChannel(MISSED, text.channelMissed, NotificationManager.IMPORTANCE_DEFAULT),
      ),
    )
    OLD_CHANNELS.forEach(manager::deleteNotificationChannel)
  }

  /**
   * The ringing call. Its sound repeats until it is answered, rejected or over. Android 12 and
   * later draw it as a call (CallStyle: the caller's face, a green and a red button). Before that
   * the app brings the same look itself, as far as Android gives a notification room for it.
   */
  fun showIncoming(call: RingingCall) {
    // Normally there since the app was opened; asking for one is quicker than making five
    if (Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(if (call.silenced) ONGOING else INCOMING) == null) createChannels()
    val screen = activity(ACTION_SHOW, call.id)
    val n = builder(if (call.silenced) ONGOING else INCOMING)
      .setContentTitle(call.name.ifEmpty { text.someone })
      .setContentText(text.incoming)
      .setCategory(Notification.CATEGORY_CALL)
      .setOngoing(true)
      .setShowWhen(false)
      .setContentIntent(screen)
      .setFullScreenIntent(screen, true)
      // Shown instead when the owner hides private notifications on the lock screen
      .setVisibility(Notification.VISIBILITY_PRIVATE)
      .setPublicVersion(builder(INCOMING).setContentTitle(text.incoming).setCategory(Notification.CATEGORY_CALL).build())
      .also { b ->
        val reject = broadcast(ACTION_REJECT, call.id)
        val answer = activity(ACTION_ANSWER, call.id)
        if (Build.VERSION.SDK_INT >= 31) {
          b.setStyle(
            Notification.CallStyle.forIncomingCall(person(call.name, call.picture), reject, answer).setIsVideo(false)
              .setAnswerButtonColorHint(ACCEPT).setDeclineButtonColorHint(REJECT),
          )
        } else {
          val face = Pictures.face(call.picture, call.name)
          b.setStyle(Notification.DecoratedCustomViewStyle())
            .setCustomContentView(views(R.layout.incoming_call_small, call, face, reject, answer))
            .setCustomBigContentView(views(R.layout.incoming_call_large, call, face, reject, answer))
            .setCustomHeadsUpContentView(views(R.layout.incoming_call_large, call, face, reject, answer))
        }
        // The phone removes it at the end of the ringing time even if this process is gone
        if (Build.VERSION.SDK_INT >= 26) b.setTimeoutAfter(call.remainingMs())
        else if (!call.silenced) legacySound(b)
      }.build()
    if (!call.silenced) n.flags = n.flags or Notification.FLAG_INSISTENT
    notify(INCOMING_ID, n)
  }

  fun cancelIncoming() = manager.cancel(INCOMING_ID)

  /** Keeps the call alive in the background (see OngoingCallService). `since`: when it connected. */
  fun ongoing(call: OngoingCall): Notification {
    createChannels()
    val b = builder(ONGOING)
      .setContentTitle(call.name.ifEmpty { text.someone })
      .setContentText(if (call.since > 0) text.ongoing else text.connecting)
      .setCategory(Notification.CATEGORY_CALL)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(app("call"))
    if (call.since > 0) b.setShowWhen(true).setWhen(call.since).setUsesChronometer(true) else b.setShowWhen(false)
    val end = broadcast(ACTION_HANG_UP, call.id, call.support)
    if (Build.VERSION.SDK_INT >= 31) b.setStyle(Notification.CallStyle.forOngoingCall(person(call.name, call.picture), end))
    else b.addAction(action(android.R.drawable.ic_menu_close_clear_cancel, text.hangUp, end))
    if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
    return b.build()
  }

  /** The one missed calls notification. `callers` is JSON: [{ n: name, c: count }]. */
  fun showMissed(total: Int, callers: String, more: Int, at: Long) {
    if (at <= store.missedAt) return
    store.missedAt = at
    val list = runCatching {
      JSONArray(callers).let { a -> List(a.length()) { a.getJSONObject(it).run { optString("n").ifEmpty { text.someone } to optInt("c", 1) } } }
    }.getOrDefault(emptyList())
    if (total <= 0) return manager.cancel(MISSED_ID)
    createChannels()
    val one = list.singleOrNull()?.takeIf { more == 0 }
    val body = if (one != null || list.isEmpty()) text.tapForCalls else text.callers(list, more)
    notify(
      MISSED_ID,
      builder(MISSED)
        .setContentTitle(one?.let { text.missedFrom(it.first, it.second) } ?: text.missed(total))
        .setContentText(body)
        .setStyle(Notification.BigTextStyle().bigText(body))
        .setCategory(if (Build.VERSION.SDK_INT >= 31) Notification.CATEGORY_MISSED_CALL else Notification.CATEGORY_EVENT)
        .setNumber(total)
        .setOnlyAlertOnce(true)
        .setAutoCancel(true)
        .setContentIntent(app("history"))
        .setDeleteIntent(broadcast(ACTION_MISSED_SEEN, at.toString()) { putExtra(EXTRA_AT, at) })
        .setVisibility(Notification.VISIBILITY_PRIVATE)
        // Without names, for a lock screen that hides private notifications
        .setPublicVersion(builder(MISSED).setContentTitle(text.missed(total)).setContentIntent(app("history")).build())
        .build(),
    )
  }

  fun cancelMissed(at: Long) {
    store.missedAt = maxOf(store.missedAt, at)
    manager.cancel(MISSED_ID)
  }

  // ---- parts ----------------------------------------------------------------------------------

  private fun notify(id: Int, n: Notification) = try {
    manager.notify(id, n)
  } catch (e: RuntimeException) {
    android.util.Log.w("IncomingCalls", "notification not shown", e)
  }

  @Suppress("DEPRECATION")
  private fun builder(channel: String) =
    (if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, channel) else Notification.Builder(context).setPriority(if (channel == INCOMING) Notification.PRIORITY_MAX else Notification.PRIORITY_DEFAULT))
      .setSmallIcon(icon).setColor(Color.parseColor("#0A7A66"))

  @Suppress("DEPRECATION")
  private fun legacySound(b: Notification.Builder) {
    b.setSound(ringtone, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build()).setVibrate(VIBRATION)
  }

  private fun action(icon: Int, label: String, intent: PendingIntent) =
    Notification.Action.Builder(Icon.createWithResource(context, icon), label, intent).build()

  private fun person(name: String, picture: Bitmap?) =
    Person.Builder().setName(name.ifEmpty { text.someone }).setImportant(true).setIcon(Icon.createWithBitmap(Pictures.face(picture, name))).build()

  private fun views(layout: Int, call: RingingCall, face: Bitmap, reject: PendingIntent, answer: PendingIntent) =
    RemoteViews(context.packageName, layout).apply {
      setInt(R.id.call_root, "setLayoutDirection", if (text.urdu) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR)
      setImageViewBitmap(R.id.call_face, face)
      setTextViewText(R.id.call_name, call.name.ifEmpty { text.someone })
      setTextViewText(R.id.call_text, text.incoming)
      for ((id, label, press) in listOf(Triple(R.id.call_reject, text.reject, reject), Triple(R.id.call_accept, text.accept, answer))) {
        setOnClickPendingIntent(id, press)
        setContentDescription(id, label)
      }
      if (layout == R.layout.incoming_call_large) {
        setTextViewText(R.id.call_reject_label, text.reject)
        setTextViewText(R.id.call_accept_label, text.accept)
      }
    }

  private val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

  // The address makes each intent belong to one call: the buttons of an old notification can never act on a new call
  private fun address(id: String) = Uri.parse("incoming-calls:$id")

  private fun activity(action: String, id: String) = PendingIntent.getActivity(context, 0, IncomingCallActivity.intent(context, action, id).setData(address(id)), flags)

  private fun broadcast(action: String, id: String, support: Boolean = false, more: Intent.() -> Unit = {}) =
    PendingIntent.getBroadcast(
      context, 0,
      Intent(context, CallActionReceiver::class.java).setAction(action).setData(address(id)).putExtra(EXTRA_CALL, id).putExtra(EXTRA_SUPPORT, support).apply(more), flags,
    )

  private fun app(open: String) = PendingIntent.getActivity(context, open.hashCode(), appIntent(context, open), flags)

  companion object {
    const val INCOMING = "incoming_calls_v3"
    const val ONGOING = "ongoing_call_v2"
    const val MISSED = "missed_calls_v1"
    // Of earlier versions of the app
    private val OLD_CHANNELS = listOf("incoming_calls", "incoming_calls_v1", "incoming_calls_v2", "active_call_v1", "call_status_v1")
    const val INCOMING_ID = 710001
    const val ONGOING_ID = 710002
    const val MISSED_ID = 710003
    // As on the call screen
    val ACCEPT = Color.parseColor("#0A7A66")
    val REJECT = Color.parseColor("#C4223B")
    val VIBRATION = longArrayOf(0, 700, 400, 700, 1200)

    /** Opens the app itself: "call" to show the call, "history" for the call history. */
    fun appIntent(context: Context, open: String): Intent =
      (context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent())
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra(EXTRA_OPEN, open)
  }
}
