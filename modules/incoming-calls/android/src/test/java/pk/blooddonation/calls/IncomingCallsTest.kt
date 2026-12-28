package pk.blooddonation.calls

import android.Manifest
import android.app.Activity
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.test.core.app.ApplicationProvider
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.util.concurrent.CopyOnWriteArrayList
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
import org.robolectric.shadows.ShadowLooper
import java.util.concurrent.TimeUnit

/**
 * Runs the real receivers, notifications, call screen and service in a simulated Android, against
 * a small HTTP server in place of the backend. Run: ./gradlew :incoming-calls:testDebugUnitTest
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w360dp-h760dp-xhdpi")
class IncomingCallsTest {
  private val app: Application = ApplicationProvider.getApplicationContext()
  private val manager = app.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  private lateinit var server: Backend
  private val id = "aaaaaaaaaaaaaaaaaaaaaaaa"
  private val other = "bbbbbbbbbbbbbbbbbbbbbbbb"

  class MainScreen : Activity()

  @Before
  fun start() {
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
    val field = CallCenter::class.java.getDeclaredField("app").apply { isAccessible = true }
    field.set(CallCenter, app)
    CallStore(app).apply { api = server.url; signIn("session1", "session1.secret") }
  }

  @After
  fun stop() {
    CallCenter.ringing?.let { CallCenter.stop(it.id, "over") }
    CallCenter.finished()
    CallCenter.listener = null
    server.close()
  }

  // ---- help ----------------------------------------------------------------------------------

  private fun push(vararg data: Pair<String, String>) {
    CallPushReceiver().onReceive(app, Intent("com.google.android.c2dm.intent.RECEIVE").apply { data.forEach { putExtra(it.first, it.second) } })
  }

  private fun callPush(call: String = id, name: String = "Ali Raza", to: String = "session1", ttl: Int = 40_000) =
    push("type" to "INCOMING_CALL", "to" to to, "callId" to call, "callerName" to name, "ttlMs" to "$ttl")

  private fun until(what: String, check: () -> Boolean) {
    repeat(300) {
      shadowOf(Looper.getMainLooper()).idle()
      if (check()) return
      Thread.sleep(10)
    }
    throw AssertionError("never happened: $what")
  }

  private fun settle() = repeat(15) { Thread.sleep(10); shadowOf(Looper.getMainLooper()).idle() }

  private fun shown(which: Int): Notification? = shadowOf(manager).getNotification(which)
  private fun Notification.line(key: String) = extras.getCharSequence(key)?.toString()
  private fun Notification.button(key: String): PendingIntent = extras.getParcelable(key, PendingIntent::class.java)!!

  /** What Android does when the button is pressed. */
  private fun press(button: PendingIntent) {
    val intent = shadowOf(button).savedIntent
    if (shadowOf(button).isBroadcastIntent) CallActionReceiver().onReceive(app, intent) else button.send()
  }

  private fun ring(call: String = id) {
    callPush(call)
    until("ringing") { shown(CallNotifications.INCOMING_ID) != null }
  }

  private fun started(): List<String> = generateSequence { shadowOf(app).nextStartedActivity }.map { it.component!!.shortClassName }.toList()

  private fun texts(v: View): List<String> = when (v) {
    is TextView -> if (v.visibility == View.VISIBLE) listOf(v.text.toString()) else emptyList()
    is ViewGroup -> if (v.visibility == View.VISIBLE) (0 until v.childCount).flatMap { texts(v.getChildAt(it)) } else emptyList()
    else -> emptyList()
  }

  private fun find(v: View, label: String): View? =
    if (v.contentDescription == label) v else (v as? ViewGroup)?.let { g -> (0 until g.childCount).firstNotNullOfOrNull { find(g.getChildAt(it), label) } }

  // ---- tests ---------------------------------------------------------------------------------

  @Test
  fun `a push rings with the caller's name, Accept and Reject, and hides the name on a private lock screen`() {
    ring()
    val n = shown(CallNotifications.INCOMING_ID)!!
    assertEquals("Ali Raza", n.line(Notification.EXTRA_TITLE))
    assertEquals(Notification.CATEGORY_CALL, n.category)
    assertNotNull(n.fullScreenIntent)
    assertTrue(n.flags and Notification.FLAG_INSISTENT != 0)
    assertTrue(n.timeoutAfter in 1..40_000)
    assertNotNull(n.button(Notification.EXTRA_ANSWER_INTENT))
    assertNotNull(n.button(Notification.EXTRA_DECLINE_INTENT))
    assertEquals(Notification.VISIBILITY_PRIVATE, n.visibility)
    assertFalse(n.publicVersion.extras.toString().contains("Ali"))
    val channel = manager.getNotificationChannel(CallNotifications.INCOMING)
    assertEquals(NotificationManager.IMPORTANCE_HIGH, channel.importance)
    assertEquals(listOf("POST /calls/$id/ringing session1.secret"), server.seen)
  }

  @Test
  fun `the same call announced twice rings once`() {
    callPush()
    callPush()
    CallCenter.incoming(app, id, "Ali Raza", "", 40_000)
    until("ringing") { shown(CallNotifications.INCOMING_ID) != null }
    callPush()
    settle()
    assertEquals(1, server.seen.size)
    assertEquals(1, shadowOf(manager).size())
  }

  @Test
  fun `a push for another login, or for nobody, is ignored`() {
    callPush(to = "someone-else")
    CallStore(app).signOut()
    callPush()
    settle()
    assertNull(shown(CallNotifications.INCOMING_ID))
    assertEquals(emptyList<String>(), server.seen)
  }

  @Test
  fun `a call that the server says is over does not ring`() {
    server.answers["ringing"] = 200 to """{"call":{"ringing":false,"remainingMs":0}}"""
    callPush()
    until("asked") { server.seen.size == 1 }
    settle()
    assertNull(shown(CallNotifications.INCOMING_ID))
  }

  @Test
  fun `a call that ended before its push arrived does not ring`() {
    push("type" to "CALL_CANCELLED", "to" to "session1", "callId" to id, "reason" to "caller_cancelled")
    callPush()
    settle()
    assertNull(shown(CallNotifications.INCOMING_ID))
    assertEquals(emptyList<String>(), server.seen)
  }

  @Test
  fun `without a server it rings for the time that is left, then stops by itself`() {
    server.close()
    callPush(ttl = 20_000)
    until("ringing") { shown(CallNotifications.INCOMING_ID) != null }
    shadowOf(Looper.getMainLooper()).idleFor(21, TimeUnit.SECONDS)
    assertNull(shown(CallNotifications.INCOMING_ID))
    callPush(other, ttl = 0)
    settle()
    assertNull(shown(CallNotifications.INCOMING_ID))
  }

  @Test
  fun `Reject tells the server, removes the notification and does not open the app`() {
    ring()
    press(shown(CallNotifications.INCOMING_ID)!!.button(Notification.EXTRA_DECLINE_INTENT))
    until("declined") { server.seen.any { it == "POST /calls/$id/decline session1.secret" } }
    assertNull(shown(CallNotifications.INCOMING_ID))
    assertEquals(emptyList<String>(), started())
    callPush()
    settle()
    assertNull("a repeated push does not ring again", shown(CallNotifications.INCOMING_ID))
  }

  @Test
  fun `Reject is sent again after a server error`() {
    ring()
    server.answers["decline"] = 503 to "{}"
    press(shown(CallNotifications.INCOMING_ID)!!.button(Notification.EXTRA_DECLINE_INTENT))
    until("sent twice") { server.seen.count { "decline" in it } == 2 }
  }

  private fun openScreen(button: PendingIntent) = Robolectric.buildActivity(IncomingCallActivity::class.java, shadowOf(button).savedIntent).setup()

  @Test
  fun `Accept is confirmed by the server, starts the call service and opens the app`() {
    shadowOf(app).grantPermissions(Manifest.permission.RECORD_AUDIO)
    ring()
    val events = mutableListOf<String>()
    CallCenter.listener = { e, call -> events += "$e $call" }
    val screen = openScreen(shown(CallNotifications.INCOMING_ID)!!.button(Notification.EXTRA_ANSWER_INTENT)).get()
    until("answered") { CallCenter.answered == id }
    assertEquals("POST /calls/$id/accept session1.secret", server.seen.last())
    assertEquals(id, OngoingCallService.call?.id)
    assertEquals(OngoingCallService::class.java.name, shadowOf(app).nextStartedService.component!!.className)
    assertTrue(started().single().endsWith("MainScreen"))
    assertEquals(listOf("answered $id"), events)
    assertNull(shown(CallNotifications.INCOMING_ID))
    assertTrue(screen.isFinishing)
  }

  @Test
  fun `news that the call was answered does not stop the phone that answers it`() {
    shadowOf(app).grantPermissions(Manifest.permission.RECORD_AUDIO)
    ring()
    val jobs = mutableListOf<Runnable>()
    val normal = CallCenter.io
    CallCenter.io = java.util.concurrent.Executor { jobs += it }
    val screen = openScreen(shown(CallNotifications.INCOMING_ID)!!.button(Notification.EXTRA_ANSWER_INTENT)).get()
    CallCenter.stop(id, "answered")
    assertTrue("Connecting…" in texts(screen.window.decorView))
    CallCenter.io = normal
    jobs.forEach(normal::execute)
    until("answered") { CallCenter.answered == id }
  }

  @Test
  fun `Accept of a call that is over or answered elsewhere opens nothing`() {
    shadowOf(app).grantPermissions(Manifest.permission.RECORD_AUDIO)
    for ((code, words) in listOf("CALL_OVER" to "Call ended", "ANSWERED_ELSEWHERE" to "Answered on another phone")) {
      val call = if (code == "CALL_OVER") id else other
      ring(call)
      server.answers["accept"] = 409 to """{"code":"$code"}"""
      val screen = openScreen(shown(CallNotifications.INCOMING_ID)!!.button(Notification.EXTRA_ANSWER_INTENT)).get()
      until(code) { words in texts(screen.window.decorView) }
      assertNull(find(screen.window.decorView, "Accept")?.takeIf { it.isShown })
      assertNull(CallCenter.answered)
      assertNull(OngoingCallService.call)
      assertEquals(emptyList<String>(), started())
      shadowOf(Looper.getMainLooper()).idleFor(3, TimeUnit.SECONDS)
      assertTrue(screen.isFinishing)
    }
  }

  @Test
  fun `Accept without a connection keeps the call so that it can be tried again`() {
    shadowOf(app).grantPermissions(Manifest.permission.RECORD_AUDIO)
    ring()
    server.answers["accept"] = 503 to "{}"
    val screen = openScreen(shown(CallNotifications.INCOMING_ID)!!.button(Notification.EXTRA_ANSWER_INTENT)).get()
    until("offline") { "No connection. Try again." in texts(screen.window.decorView) }
    server.answers["accept"] = 200 to "{}"
    find(screen.window.decorView, "Accept")!!.performClick()
    until("answered") { CallCenter.answered == id }
  }

  @Test
  fun `the microphone is asked for only on Accept, and refusing keeps the call`() {
    ring()
    val screen = openScreen(shown(CallNotifications.INCOMING_ID)!!.button(Notification.EXTRA_ANSWER_INTENT)).get()
    assertEquals(listOf(Manifest.permission.RECORD_AUDIO), shadowOf(screen).lastRequestedPermission.requestedPermissions.toList())
    screen.onRequestPermissionsResult(1, arrayOf(Manifest.permission.RECORD_AUDIO), intArrayOf(-1))
    assertTrue("Allow the microphone to answer this call." in texts(screen.window.decorView))
    assertFalse(server.seen.any { "accept" in it })
    assertEquals(id, CallCenter.ringing?.id)
  }

  @Test
  fun `the caller hanging up stops the notification and the screen`() {
    ring()
    val screen = openScreen(shown(CallNotifications.INCOMING_ID)!!.fullScreenIntent).get()
    push("type" to "CALL_CANCELLED", "to" to "session1", "callId" to id, "reason" to "caller_cancelled")
    until("over") { "Call ended" in texts(screen.window.decorView) }
    assertNull(shown(CallNotifications.INCOMING_ID))
  }

  @Test
  fun `a second call does not disturb the one that rings`() {
    ring()
    callPush(other, "Sara")
    settle()
    assertEquals("Ali Raza", shown(CallNotifications.INCOMING_ID)!!.line(Notification.EXTRA_TITLE))
    push("type" to "CALL_CANCELLED", "to" to "session1", "callId" to other, "reason" to "caller_cancelled")
    settle()
    assertEquals(id, CallCenter.ringing?.id)
  }

  @Test
  fun `an answered call that the app never picks up is ended`() {
    shadowOf(app).grantPermissions(Manifest.permission.RECORD_AUDIO)
    ring()
    openScreen(shown(CallNotifications.INCOMING_ID)!!.button(Notification.EXTRA_ANSWER_INTENT))
    until("answered") { CallCenter.answered == id }
    shadowOf(Looper.getMainLooper()).idleFor(46, TimeUnit.SECONDS)
    until("ended") { server.seen.any { "/end " in it } }
    assertNull(OngoingCallService.call)
  }

  private fun missed(at: Long, total: Int, callers: String, more: Int = 0) =
    push("type" to "MISSED_CALLS", "to" to "session1", "at" to "$at", "total" to "$total", "callers" to callers, "more" to "$more")

  @Test
  fun `missed calls share one notification that is replaced, never repeated or turned back`() {
    missed(10, 1, """[{"n":"Ali","c":1}]""")
    assertEquals("Missed call from Ali", shown(CallNotifications.MISSED_ID)!!.line(Notification.EXTRA_TITLE))
    missed(30, 3, """[{"n":"Ali","c":3}]""")
    missed(20, 2, """[{"n":"Ali","c":2}]""")
    missed(30, 3, """[{"n":"Ali","c":3}]""")
    assertEquals("3 missed calls from Ali", shown(CallNotifications.MISSED_ID)!!.line(Notification.EXTRA_TITLE))
    missed(40, 6, """[{"n":"Sara","c":1},{"n":"Ali","c":3}]""", 2)
    val n = shown(CallNotifications.MISSED_ID)!!
    assertEquals("6 missed calls", n.line(Notification.EXTRA_TITLE))
    assertEquals("Sara, Ali (3), +2 more", n.line(Notification.EXTRA_TEXT))
    assertEquals(1, shadowOf(manager).size())
    assertFalse(n.publicVersion.extras.toString().contains("Ali"))
    assertEquals("history", shadowOf(n.contentIntent).savedIntent.getStringExtra(EXTRA_OPEN))
    press(n.deleteIntent)
    until("marked as seen") { server.seen.any { it == "POST /calls/missed/seen session1.secret" } }
    missed(50, 0, "[]")
    assertNull(shown(CallNotifications.MISSED_ID))
  }

  @Test
  @Config(sdk = [24, 28, 31, 34])
  fun `rings, rejects and shows the running call on older Android versions`() {
    ring()
    val n = shown(CallNotifications.INCOMING_ID)!!
    assertEquals("Ali Raza", n.line(Notification.EXTRA_TITLE))
    CallCenter.reject(app, id)
    until("declined") { server.seen.any { "decline" in it } }
    OngoingCallService.start(app, OngoingCall(other, "Ali Raza", false, claimed = true, since = System.currentTimeMillis()))
    val service = Robolectric.buildService(OngoingCallService::class.java).create().startCommand(0, 1).get()
    assertEquals(CallNotifications.ONGOING_ID, shadowOf(service).lastForegroundNotificationId)
  }

  @Test
  fun `the call screen in every look`() {
    val out = System.getProperty("screens")?.takeIf { it.isNotEmpty() }?.let(::File)
    for ((n, look) in listOf("light" to (false to false), "dark" to (true to false), "urdu" to (false to true), "urdu-dark" to (true to true)).withIndex()) {
      val call = "%024x".format(n + 1)
      CallStore(app).apply { dark = look.second.first; urdu = look.second.second }
      ring(call)
      val screen = openScreen(shown(CallNotifications.INCOMING_ID)!!.fullScreenIntent).get()
      val view = screen.window.decorView
      val rtl = look.second.second
      val accept = find(view, if (rtl) "قبول کریں" else "Accept")!!
      val reject = find(view, if (rtl) "مسترد کریں" else "Reject")!!
      val x = { v: View -> IntArray(2).also(v::getLocationInWindow)[0] }
      assertEquals("mirrored in Urdu", rtl, x(accept) < x(reject))
      assertTrue(accept.height >= 48 * screen.resources.displayMetrics.density)
      out?.let {
        val picture = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        view.draw(Canvas(picture))
        it.mkdirs()
        File(it, "incoming-${look.first}.png").outputStream().use { s -> picture.compress(Bitmap.CompressFormat.PNG, 100, s) }
      }
      reject.performClick()
      settle()
      assertTrue(screen.isFinishing)
    }
  }

  /** Answers like the backend; `answers` changes one route. */
  private class Backend {
    val seen = CopyOnWriteArrayList<String>()
    val answers = java.util.concurrent.ConcurrentHashMap<String, Pair<Int, String>>()
    private val socket = ServerSocket(0, 20, InetAddress.getByName("127.0.0.1"))
    val url = "http://127.0.0.1:${socket.localPort}"

    init {
      Thread {
        while (true) {
          val s = try { socket.accept() } catch (e: Exception) { break }
          s.use {
            val input = s.getInputStream().bufferedReader()
            val (method, path) = (input.readLine() ?: return@use).split(" ")
            var key = ""
            var length = 0
            while (true) {
              val line = input.readLine()?.takeIf { it.isNotEmpty() } ?: break
              if (line.startsWith("X-Call-Key: ", true)) key = line.substring(12)
              if (line.startsWith("Content-Length: ", true)) length = line.substring(16).toInt()
            }
            repeat(length) { input.read() }
            seen += "$method $path $key"
            val (status, body) = answers[path.substringAfterLast('/')] ?: (200 to """{"call":{"ringing":true,"remainingMs":30000,"peer":{"name":"Ali Raza"}}}""")
            s.getOutputStream().write("HTTP/1.1 $status X\r\nContent-Length: ${body.toByteArray().size}\r\nConnection: close\r\n\r\n$body".toByteArray())
          }
        }
      }.apply { isDaemon = true }.start()
    }

    fun close() = socket.close()
  }
}
