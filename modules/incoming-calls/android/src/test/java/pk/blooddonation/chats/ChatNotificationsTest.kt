package pk.blooddonation.chats

import android.app.Activity
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Build
import android.os.Looper
import android.view.View
import android.widget.FrameLayout
import androidx.test.core.app.ApplicationProvider
import expo.modules.core.interfaces.ReactActivityLifecycleListener
import java.io.File
import java.time.Duration
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowSystemClock
import pk.blooddonation.calls.AppVisibility
import pk.blooddonation.calls.Backend
import pk.blooddonation.calls.CallApi
import pk.blooddonation.calls.CallCenter
import pk.blooddonation.calls.CallStore
import pk.blooddonation.calls.IncomingCallsPackage

/** Chat pushes from Google's push service to what is in the notification area, in a simulated Android. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w360dp-h760dp-xhdpi")
class ChatNotificationsTest {
  private val app: Application = ApplicationProvider.getApplicationContext()
  private val manager = app.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  private lateinit var server: Backend
  private val ali = "r_" + "a".repeat(24)
  private val sara = "s_" + "b".repeat(24)
  private val start = System.currentTimeMillis()
  private var visible: Activity? = null

  class MainScreen : Activity()

  @Before
  fun begin() {
    CallStore.cipher = object : CallStore.Sealer {
      override fun seal(plain: String) = plain
      override fun open(sealed: String) = sealed
    }
    CallApi.RETRY_MS = longArrayOf(10)
    server = Backend()
    val main = ComponentName(app, MainScreen::class.java)
    shadowOf(app.packageManager).apply {
      addActivityIfNotPresent(main)
      addIntentFilterForActivity(main, IntentFilter(Intent.ACTION_MAIN).apply { addCategory(Intent.CATEGORY_LAUNCHER) })
    }
    CallCenter.use(app)
    CallCenter::class.java.getDeclaredField("app").apply { isAccessible = true }.set(CallCenter, app)
    CallStore(app).apply { api = server.url; signIn("session1", "session1.secret") }
    ChatCenter.screen("", false)
    ChatCenter.takeOpened()
    ChatCenter.soundAt = 0
  }

  @After
  fun end() {
    visible?.let { AppVisibility.onActivityStopped(it) }
    ChatCenter.listener = null
    server.close()
  }

  // ---- help ----------------------------------------------------------------------------------

  private fun lines(vararg texts: String, at: Long) = JSONArray(texts.mapIndexed { i, t -> JSONObject().put("k", "text").put("t", t).put("at", at - (texts.size - 1 - i) * 10) }).toString()

  /** `n` counts the pushes about a conversation; the message is as old as its number. */
  private fun data(key: String, name: String, n: Long, unread: Int, vararg texts: String, alert: Boolean = true, at: Long = start + n * 100, lang: String = "en") = mapOf(
    "type" to "chat_v2", "key" to key, "name" to name, "lines" to lines(*texts, at = at), "unread" to "$unread", "at" to "$at",
    "seq" to "${start + n * 100}", "alert" to if (alert) "1" else "0", "lang" to lang,
  )

  private fun send(data: Map<String, String>, to: String = "session1", ageMs: Long = 0) {
    ChatPushReceiver().onReceive(app, Intent("com.google.android.c2dm.intent.RECEIVE").apply {
      data.forEach { putExtra(it.key, it.value) }
      putExtra("to", to)
      putExtra("sentAt", "${System.currentTimeMillis() - ageMs}")
    })
    settle()
  }

  private fun read(key: String, n: Long) = send(mapOf("type" to "chat_read", "key" to key, "at" to "$start", "seq" to "${start + n * 100}"))
  private fun answer(vararg items: Map<String, String>, at: Long = System.currentTimeMillis()) {
    server.answers["notifications"] = 200 to JSONObject().put("success", true).put("at", at).put("items", JSONArray(items.map { JSONObject(it) })).toString()
  }

  /** Until everything that has arrived is handled. */
  private fun settle() = repeat(3) {
    val handled = CountDownLatch(1)
    shadowOf(Looper.getMainLooper()).idle()
    ChatCenter.turn.execute { handled.countDown() }
    assertTrue(handled.await(20, TimeUnit.SECONDS))
    shadowOf(Looper.getMainLooper()).idle()
  }
  private fun quietTimeOver() = ShadowSystemClock.advanceBy(Duration.ofSeconds(10))
  private fun shown(key: String): Notification? = shadowOf(manager).getNotification("chat_$key", ChatNotifications.ID)
  private fun summary(): Notification? = shadowOf(manager).getNotification("chat_summary", ChatNotifications.ID)
  private fun Notification.line(key: String) = extras.getCharSequence(key)?.toString()
  private fun Notification.alerts() = groupAlertBehavior == Notification.GROUP_ALERT_CHILDREN
  private fun Notification.said() = Notification.MessagingStyle.Message.getMessagesFromBundleArray(extras.getParcelableArray(Notification.EXTRA_MESSAGES)).map { it.text.toString() }
  private fun open() { visible = Robolectric.buildActivity(MainScreen::class.java).get().also { AppVisibility.onActivityStarted(it) } }
  private fun asked() = server.seen.count { it.startsWith("GET /chats/notifications session1.secret") }

  // ---- showing -------------------------------------------------------------------------------

  @Test
  fun `a push shows the sender, the message, and nothing of it on a private lock screen`() {
    send(data(ali, "Ali Raza", 1, 1, "Are you coming?"))
    val n = shown(ali)!!
    assertEquals("Ali Raza", n.line(Notification.EXTRA_TITLE))
    assertEquals("Are you coming?", n.line(Notification.EXTRA_TEXT))
    assertEquals(Notification.CATEGORY_MESSAGE, n.category)
    assertTrue(n.alerts())
    assertEquals(Notification.VISIBILITY_PRIVATE, n.visibility)
    assertEquals("New message", n.publicVersion.line(Notification.EXTRA_TITLE))
    assertFalse("Ali" in n.publicVersion.extras.toString() || "coming" in n.publicVersion.extras.toString())
    assertFalse("Ali" in summary()!!.publicVersion.extras.toString())
    assertEquals(NotificationManager.IMPORTANCE_HIGH, manager.getNotificationChannel(ChatNotifications.CHANNEL).importance)
    repeat(200) { if (server.seen.isEmpty()) Thread.sleep(10) }
    assertEquals("the sender sees two ticks", listOf("POST /chats/$ali/delivered session1.secret"), server.seen)
    assertNull("no message text in what the phone keeps", app.getSharedPreferences("chat_notifications", 0).all.values.find { "coming" in "$it" })
  }

  @Test
  fun `ten messages from one person are one notification that counts them`() {
    for (i in 1..10) send(data(ali, "Ali Raza", i.toLong(), i, *(maxOf(1, i - 4)..i).map { "message $it" }.toTypedArray(), alert = i == 1))
    assertEquals("one conversation and the line that holds the group", 2, shadowOf(manager).size())
    val n = shown(ali)!!
    assertEquals("10 new messages", n.line(Notification.EXTRA_SUB_TEXT))
    assertEquals(10, n.number)
    assertEquals("message 10", n.line(Notification.EXTRA_TEXT))
    assertEquals((6..10).map { "message $it" }, n.said())
    assertFalse("only the first of a burst makes a sound", n.alerts())
  }

  @Test
  fun `several conversations are grouped with a total, and each stays its own`() {
    send(data(ali, "Ali Raza", 1, 5, "five"))
    send(data(sara, "Sara Khan", 2, 3, "three"))
    assertEquals("8 new messages from 2 conversations", summary()!!.line(Notification.EXTRA_TEXT))
    assertEquals(listOf("Sara Khan: three", "Ali Raza: five"), summary()!!.extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)!!.map { it.toString() })
    assertEquals(setOf(ChatNotifications.GROUP), setOf(shown(ali)!!.group, shown(sara)!!.group, summary()!!.group))
    assertFalse("two people at once make one sound", shown(sara)!!.alerts())
    // Sara's is swiped away
    manager.cancel("chat_$sara", ChatNotifications.ID)
    ChatDismissedReceiver().onReceive(app, shadowOf(shown(ali)!!.deleteIntent).savedIntent)
    settle()
    assertEquals("5 new messages", summary()!!.line(Notification.EXTRA_TEXT))
  }

  @Test
  fun `a repeated or overtaken push changes nothing`() {
    send(data(ali, "Ali Raza", 2, 2, "one", "two"))
    quietTimeOver()
    send(data(ali, "Ali Raza", 2, 2, "one", "two"))
    send(data(ali, "Ali Raza", 1, 1, "one"))
    assertEquals(listOf("one", "two"), shown(ali)!!.said())
    assertTrue("not drawn again", shown(ali)!!.alerts())
    manager.cancel("chat_$ali", ChatNotifications.ID)
    send(data(ali, "Ali Raza", 2, 2, "one", "two"))
    assertNull("swiped away stays away", shown(ali))
  }

  @Test
  fun `a deleted message leaves the notification without a sound`() {
    send(data(ali, "Ali Raza", 2, 2, "one", "secret"))
    quietTimeOver()
    send(data(ali, "Ali Raza", 3, 1, "one", at = start + 100))
    assertEquals(listOf("one"), shown(ali)!!.said())
    assertFalse(shown(ali)!!.alerts())
    assertNull(shown(ali)!!.line(Notification.EXTRA_SUB_TEXT))
  }

  @Test
  fun `reading, here or elsewhere, removes it, and a push that was still on its way stays silent`() {
    send(data(ali, "Ali Raza", 1, 1, "one"))
    send(data(sara, "Sara Khan", 1, 1, "hello"))
    read(ali, 3)
    assertNull(shown(ali))
    assertNotNull(shown(sara))
    assertEquals("New message", summary()!!.line(Notification.EXTRA_TEXT))
    send(data(ali, "Ali Raza", 2, 2, "one", "two"))
    assertNull(shown(ali))
    ChatCenter.read(app, sara, start + 100)
    settle()
    assertEquals(0, shadowOf(manager).size())
    send(data(sara, "Sara Khan", 5, 1, "hello", at = start + 100))
    assertNull(shown(sara))
    send(data(sara, "Sara Khan", 6, 1, "a new one"))
    assertNotNull(shown(sara))
  }

  @Test
  fun `the app on screen shows a message itself, and the conversation that is open never notifies`() {
    open()
    ChatCenter.screen(ali, true)
    send(data(ali, "Ali Raza", 1, 1, "one"))
    send(data(sara, "Sara Khan", 1, 1, "hello"))
    assertEquals(0, shadowOf(manager).size())
    // Without its connection the app has no banner
    ChatCenter.screen(ali, false)
    send(data(ali, "Ali Raza", 2, 2, "one", "two"))
    send(data(sara, "Sara Khan", 2, 2, "hello", "you there?"))
    assertNull(shown(ali))
    assertNotNull(shown(sara))
    // The phone is locked, or another app is opened, with the conversation still there
    AppVisibility.onActivityStopped(visible!!)
    visible = null
    ChatCenter.screen(ali, true)
    send(data(ali, "Ali Raza", 3, 3, "one", "two", "three"))
    assertNotNull(shown(ali))
  }

  @Test
  fun `a push for another login, or for nobody, shows nothing`() {
    send(data(ali, "Ali Raza", 1, 1, "one"), to = "session0")
    send(data("x_1", "Ali Raza", 1, 1, "one"))
    CallCenter.signOut(app)
    settle()
    send(data(ali, "Ali Raza", 2, 1, "one"))
    assertEquals(0, shadowOf(manager).size())
    assertEquals(emptyList<String>(), server.seen)
  }

  @Test
  fun `signing out removes every conversation`() {
    send(data(ali, "Ali Raza", 1, 1, "one"))
    send(data(sara, "Sara Khan", 1, 1, "hello"))
    CallCenter.signOut(app)
    settle()
    assertEquals(0, shadowOf(manager).size())
  }

  // ---- after being offline -------------------------------------------------------------------

  @Test
  fun `back online, the waiting pushes become one look at the server and one sound`() {
    send(data(ali, "Ali Raza", 1, 1, "old"))
    quietTimeOver()
    // Meanwhile: Ali's were read on another phone, Sara wrote three
    answer(data(sara, "Sara Khan", 90, 3, "1", "2", "3"), at = start + 60_000)
    send(data(sara, "Sara Khan", 50, 1, "1"), ageMs = 600_000)
    send(data(sara, "Sara Khan", 51, 2, "1", "2"), ageMs = 500_000)
    send(data(ali, "Ali Raza", 52, 2, "old", "older"), ageMs = 400_000)
    assertEquals(1, asked())
    assertNull(shown(ali))
    assertEquals(listOf("1", "2", "3"), shown(sara)!!.said())
    assertTrue(shown(sara)!!.alerts())
    assertEquals(2, shadowOf(manager).size())
  }

  @Test
  fun `a conversation that was swiped away does not come back with the list`() {
    send(data(ali, "Ali Raza", 1, 1, "one"))
    manager.cancel("chat_$ali", ChatNotifications.ID)
    answer(data(ali, "Ali Raza", 40, 1, "one", at = start + 100), data(sara, "Sara Khan", 90, 1, "hello"), at = start + 60_000)
    send(data(sara, "Sara Khan", 2, 1, "hello"), ageMs = 600_000)
    assertNull(shown(ali))
    assertNotNull(shown(sara))
  }

  @Test
  fun `when the server can't be reached a late push is shown as it is`() {
    server.close()
    send(data(ali, "Ali Raza", 1, 1, "one"), ageMs = 600_000)
    assertNotNull(shown(ali))
  }

  @Test
  fun `a login that has ended gets no message text after being offline`() {
    send(data(ali, "Ali Raza", 1, 1, "one"))
    server.answers["notifications"] = 401 to "{}"
    send(data(sara, "Sara Khan", 1, 1, "secret"), ageMs = 600_000)
    assertEquals(0, shadowOf(manager).size())
  }

  @Test
  fun `when Google says that pushes were dropped, the phone asks for the list`() {
    answer(data(ali, "Ali Raza", 1, 4, "four"))
    ChatPushReceiver().onReceive(app, Intent("com.google.android.c2dm.intent.RECEIVE").putExtra("message_type", "deleted_messages"))
    settle()
    assertEquals("4 new messages", shown(ali)!!.line(Notification.EXTRA_SUB_TEXT))
  }

  // ---- opening -------------------------------------------------------------------------------

  private fun lifecycle(): ReactActivityLifecycleListener = IncomingCallsPackage().createReactActivityLifecycleListeners(app).single()

  @Test
  fun `a tap opens exactly that conversation, once, whether the app was closed or open`() {
    send(data(ali, "Ali Raza", 1, 1, "one"))
    send(data(sara, "Sara Khan", 1, 1, "hello"))
    val taps = listOf(ali, sara).associateWith { shadowOf(shown(it)!!.contentIntent).savedIntent }
    // Closed: Android starts the app with it, before there is any JavaScript
    val activity = Robolectric.buildActivity(MainScreen::class.java, taps[ali]).get()
    lifecycle().onCreate(activity, null)
    assertEquals(ali, ChatCenter.takeOpened())
    assertNull(ChatCenter.takeOpened())
    // Android starts it again later with the same intent
    lifecycle().onCreate(activity, null)
    assertNull(ChatCenter.takeOpened())
    // Open
    var told = 0
    ChatCenter.listener = { told += 1 }
    lifecycle().onNewIntent(taps[sara]!!)
    lifecycle().onNewIntent(taps[sara]!!)
    assertEquals(1, told)
    assertEquals(sara, ChatCenter.takeOpened())
    // A later message of the same conversation can be tapped again
    send(data(sara, "Sara Khan", 2, 1, "again"))
    lifecycle().onNewIntent(shadowOf(shown(sara)!!.contentIntent).savedIntent)
    assertEquals(sara, ChatCenter.takeOpened())
    lifecycle().onNewIntent(shadowOf(summary()!!.contentIntent).savedIntent)
    assertEquals("the total opens the list", "", ChatCenter.takeOpened())
  }

  @Test
  fun `the app drops what the server no longer calls unread, but nothing newer`() {
    send(data(ali, "Ali Raza", 1, 1, "one"))
    send(data(sara, "Sara Khan", 1, 1, "hello"))
    val before = ChatNotifications(app).shown().associate { it.key to it.seq }
    send(data(sara, "Sara Khan", 2, 2, "hello", "new"))
    ChatCenter.drop(app, before)
    settle()
    assertNull(shown(ali))
    assertNotNull(shown(sara))
  }

  // ---- looks ---------------------------------------------------------------------------------

  @Test
  @Config(sdk = [24, 28, 30, 31, 33, 34, 35])
  fun `works on every Android version`() {
    send(data(ali, "Ali Raza", 1, 2, "one", "two"))
    send(data(sara, "سارہ", 2, 1, "سلام", lang = "ur"))
    assertEquals("Ali Raza", shown(ali)!!.line(Notification.EXTRA_TITLE))
    assertEquals("2 گفتگوؤں سے 3 نئے پیغامات", summary()!!.line(Notification.EXTRA_TEXT))
    if (Build.VERSION.SDK_INT >= 33) assertEquals("chat_$ali", shown(ali)!!.shortcutId)
    val out = System.getProperty("screens")?.takeIf { it.isNotEmpty() }?.let(::File) ?: return
    for ((name, n) in mapOf("one" to shown(ali)!!, "summary" to summary()!!)) {
      val view = Notification.Builder.recoverBuilder(app, n).createBigContentView()?.apply(app, FrameLayout(app)) ?: continue
      val width = (328 * app.resources.displayMetrics.density).toInt()
      view.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED))
      view.layout(0, 0, width, view.measuredHeight)
      val picture = Bitmap.createBitmap(view.width, maxOf(1, view.height), Bitmap.Config.ARGB_8888).apply { eraseColor(-1) }
      view.draw(Canvas(picture))
      out.mkdirs()
      File(out, "chat-${Build.VERSION.SDK_INT}-$name.png").outputStream().use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
  }
}
