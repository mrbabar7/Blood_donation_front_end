package pk.blooddonation.chats

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Person
import android.content.Context
import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.Color
import android.graphics.drawable.Icon
import android.os.Build
import android.os.Bundle
import pk.blooddonation.calls.CallNotifications
import pk.blooddonation.calls.Pictures

internal const val EXTRA_CHAT = "pk.blooddonation.chats.CHAT"
internal const val EXTRA_TAP = "pk.blooddonation.chats.TAP"

/** A chat notification that is on the phone now. */
internal class ShownChat(val key: String, val name: String, val line: String, val unread: Int, val at: Long, val seq: Long, val urdu: Boolean)

/**
 * Chats in the notification area: one notification for each conversation, updated in place, and a
 * line that holds them together. What is on the phone is read back from Android, so there is no
 * list of our own that could go wrong.
 */
internal class ChatNotifications(private val context: Context) {
  private val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  private val icon: Int
    get() = context.resources.getIdentifier("notification_icon", "drawable", context.packageName).takeIf { it != 0 } ?: android.R.drawable.stat_notify_chat

  fun shown(): List<ShownChat> = manager.activeNotifications.mapNotNull { n ->
    n.notification.extras.getBundle(EXTRA_CHAT)?.run {
      ShownChat(getString("key").orEmpty(), getString("name").orEmpty(), getString("line").orEmpty(), getInt("unread"), getLong("at"), getLong("seq"), getBoolean("urdu"))
    }
  }

  /** `alert`: with sound and pop-up. Otherwise it appears or changes silently. */
  fun show(push: ChatPush, alert: Boolean) {
    val text = ChatText(push.urdu)
    createChannel(text)
    val name = push.name.ifEmpty { text.hidden }
    val stored = Pictures.stored(context, push.photo)
    val face = Pictures.face(stored, name)
    val line = push.lines.last().let { text.line(it.kind, it.text) }
    val b = builder()
      .setContentTitle(name)
      .setContentText(line)
      .setStyle(conversation(push, text, name, Icon.createWithBitmap(face)))
      .setLargeIcon(face)
      .setCategory(Notification.CATEGORY_MESSAGE)
      .setNumber(push.unread)
      .setWhen(push.at).setShowWhen(true)
      .setGroup(GROUP).setSortKey("%019d".format(Long.MAX_VALUE - push.at))
      .setAutoCancel(true)
      .setContentIntent(open("chat", push.key, push.seq))
      .setDeleteIntent(dismissed())
      .setVisibility(Notification.VISIBILITY_PRIVATE)
      // Without name or text, for a lock screen that hides private notifications
      .setPublicVersion(builder().setContentTitle(text.messages(push.unread)).setCategory(Notification.CATEGORY_MESSAGE).build())
      .addExtras(Bundle().apply {
        putBundle(EXTRA_CHAT, Bundle().apply {
          putString("key", push.key); putString("name", name); putString("line", line); putInt("unread", push.unread)
          putLong("at", push.at); putLong("seq", push.seq); putBoolean("urdu", push.urdu)
        })
      })
    if (push.unread > 1) b.setSubText(text.messages(push.unread))
    sound(b, alert)
    if (Build.VERSION.SDK_INT >= 33) shortcut(push, name, Icon.createWithBitmap(face))?.let(b::setShortcutId)
    if (post(push.key, b.build())) summary(ShownChat(push.key, name, line, push.unread, push.at, push.seq, push.urdu))
  }

  fun cancel(keys: Collection<String>) {
    if (keys.isEmpty()) return
    keys.forEach { manager.cancel(TAG + it, ID) }
    forgetShortcuts(keys)
    summary(gone = keys)
  }

  /** The line that holds the conversations together. Android may list a change of a moment ago late, so it is passed. */
  fun summary(changed: ShownChat? = null, gone: Collection<String> = emptyList()) {
    val list = (shown().filter { it.key != changed?.key && it.key !in gone } + listOfNotNull(changed)).sortedByDescending { it.at }
    if (list.isEmpty()) return manager.cancel(SUMMARY, ID)
    val text = ChatText(list.first().urdu)
    val total = text.summary(list.sumOf { it.unread }, list.size)
    val style = Notification.InboxStyle().setSummaryText(total)
    list.take(6).forEach { style.addLine("${it.name}: ${it.line}") }
    val b = builder()
      .setContentTitle(text.channel)
      .setContentText(total)
      .setStyle(style)
      .setSubText(total)
      .setCategory(Notification.CATEGORY_MESSAGE)
      .setWhen(list.first().at).setShowWhen(true)
      .setGroup(GROUP).setGroupSummary(true)
      .setAutoCancel(true)
      .setContentIntent(open("chats", "", list.first().seq))
      .setVisibility(Notification.VISIBILITY_PRIVATE)
      .setPublicVersion(builder().setContentTitle(total).setCategory(Notification.CATEGORY_MESSAGE).build())
    // Only a conversation makes a sound, never this
    if (Build.VERSION.SDK_INT >= 26) b.setGroupAlertBehavior(Notification.GROUP_ALERT_CHILDREN)
    post(null, b.build())
  }

  // ---- parts ----------------------------------------------------------------------------------

  private fun conversation(push: ChatPush, text: ChatText, name: String, face: Icon): Notification.MessagingStyle {
    if (Build.VERSION.SDK_INT >= 28) {
      val sender = Person.Builder().setName(name).setKey(push.key).setIcon(face).build()
      return Notification.MessagingStyle(Person.Builder().setName(text.you).build()).also { s ->
        push.lines.forEach { s.addMessage(text.line(it.kind, it.text), it.at, sender) }
      }
    }
    @Suppress("DEPRECATION")
    return Notification.MessagingStyle(text.you).also { s -> push.lines.forEach { s.addMessage(text.line(it.kind, it.text), it.at, name) } }
  }

  /** Lets Android 13 and later show it as a conversation, with the face in front. Not listed on the app's icon. */
  private fun shortcut(push: ChatPush, name: String, face: Icon): String? = try {
    val id = TAG + push.key
    context.getSystemService(ShortcutManager::class.java).pushDynamicShortcut(
      ShortcutInfo.Builder(context, id).setShortLabel(name).setIcon(face).setLongLived(true)
        .setExcludedFromSurfaces(ShortcutInfo.SURFACE_LAUNCHER)
        .setPerson(Person.Builder().setName(name).setKey(push.key).setIcon(face).build())
        .setIntent(intent("chat", push.key, 0).setAction(Intent.ACTION_VIEW)).build(),
    )
    id
  } catch (e: RuntimeException) {
    null // the notification is complete without it
  }

  private fun forgetShortcuts(keys: Collection<String>) {
    if (Build.VERSION.SDK_INT >= 33) runCatching { context.getSystemService(ShortcutManager::class.java).removeLongLivedShortcuts(keys.map { TAG + it }) }
  }

  private fun createChannel(text: ChatText) {
    if (Build.VERSION.SDK_INT < 26 || manager.getNotificationChannel(CHANNEL) != null) return
    manager.createNotificationChannel(NotificationChannel(CHANNEL, text.channel, NotificationManager.IMPORTANCE_HIGH).apply { enableVibration(true) })
  }

  @Suppress("DEPRECATION")
  private fun builder() =
    (if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, CHANNEL) else Notification.Builder(context))
      .setSmallIcon(icon).setColor(Color.parseColor("#0A7A66"))

  @Suppress("DEPRECATION")
  private fun sound(b: Notification.Builder, alert: Boolean) {
    if (Build.VERSION.SDK_INT >= 26) b.setGroupAlertBehavior(if (alert) Notification.GROUP_ALERT_CHILDREN else Notification.GROUP_ALERT_SUMMARY)
    else if (alert) b.setDefaults(Notification.DEFAULT_ALL).setPriority(Notification.PRIORITY_HIGH)
  }

  private fun post(key: String?, n: Notification) = try {
    manager.notify(if (key == null) SUMMARY else TAG + key, ID, n)
    true
  } catch (e: RuntimeException) {
    android.util.Log.w("ChatNotifications", "notification not shown", e)
    false
  }

  /** `seq` tells one notification from the next: each can be opened once (see ChatCenter.tapped). */
  private fun intent(what: String, key: String, seq: Long) =
    // The category makes each conversation's intent its own. The app doesn't read it.
    CallNotifications.appIntent(context, what).addCategory("chat.$key").putExtra(EXTRA_CHAT, key).putExtra(EXTRA_TAP, seq)

  private fun open(what: String, key: String, seq: Long) = PendingIntent.getActivity(context, 0, intent(what, key, seq), FLAGS)

  private fun dismissed() = PendingIntent.getBroadcast(context, 0, Intent(context, ChatDismissedReceiver::class.java), FLAGS)

  companion object {
    /** The person's own settings for it stay: earlier versions of the app used the same one. */
    const val CHANNEL = "chat_messages_v1"
    const val GROUP = "chats"
    const val TAG = "chat_"
    const val SUMMARY = "chat_summary"
    const val ID = 720001
    private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
  }
}
