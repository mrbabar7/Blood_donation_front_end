package pk.blooddonation.calls

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.os.Bundle
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import pk.blooddonation.chats.ChatCenter
import pk.blooddonation.chats.EXTRA_CHAT
import pk.blooddonation.chats.EXTRA_TAP

/** The JavaScript side is modules/incoming-calls/index.ts. */
class IncomingCallsModule : Module() {
  private val context: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  /** React Native stops JavaScript timers while the app is in the background, except during such a task. */
  private var timers: Int? = null

  private fun keepTimers(on: Boolean) {
    val tasks = HeadlessJsTaskContext.getInstance(appContext.reactContext as? ReactContext ?: return)
    if (on && timers == null) timers = tasks.startTask(HeadlessJsTaskConfig("OngoingCall", Arguments.createMap(), 0, true))
    if (!on) timers?.let { timers = null; if (tasks.isTaskRunning(it)) tasks.finishTask(it) }
  }

  override fun definition() = ModuleDefinition {
    Name("IncomingCalls")
    Events("onCall")

    OnCreate {
      CallCenter.use(context)
      CallCenter.listener = { event, id -> sendEvent("onCall", mapOf("event" to event, "callId" to id)) }
    }
    OnDestroy { CallCenter.listener = null }

    // ---- this phone rings for the signed-in account
    Function("configure") { api: String, urdu: Boolean, dark: Boolean ->
      CallStore(context).let { it.api = api; it.urdu = urdu; it.dark = dark }
      CallNotifications(context).createChannels()
    }
    Function("session") { CallStore(context).run { if (key == null) "" else session } }
    Function("signIn") { session: String, key: String -> CallStore(context).signIn(session, key) }
    Function("signOut") { CallCenter.signOut(context) }

    // ---- incoming
    Function("showIncoming") { id: String, name: String, photo: String, remainingMs: Double ->
      CallCenter.incoming(context, id, name, photo, remainingMs.toLong())
    }
    Function("endIncoming") { id: String, reason: String -> CallCenter.main.post { CallCenter.use(context); CallCenter.stop(id, reason) } }
    Function("takeAnswered") { CallCenter.answered.also { CallCenter.answered = null } }
    Function("takeOpened") { CallCenter.opened.also { CallCenter.opened = null } }

    // ---- a call that is going on
    Function("startOngoing") { id: String, name: String, support: Boolean ->
      CallCenter.main.post {
        CallCenter.use(context)
        keepTimers(true)
        val now = OngoingCallService.call
        if (now?.id == id) now.claimed = true else OngoingCallService.start(context, OngoingCall(id, name, support, claimed = true))
      }
    }
    Function("updateOngoing") { id: String, name: String, connectedMs: Double ->
      CallCenter.main.post {
        val now = OngoingCallService.call
        if (now?.id == id) {
          OngoingCallService.replace(OngoingCall(id, name.ifEmpty { now.name }, now.support, now.picture, true, System.currentTimeMillis() - connectedMs.toLong()))
          OngoingCallService.update(context)
        }
      }
    }
    Function("stopOngoing") {
      CallCenter.main.post {
        CallCenter.use(context)
        keepTimers(false)
        CallCenter.finished()
      }
    }

    // ---- missed calls and settings
    Function("clearMissed") { at: Double -> CallNotifications(context).cancelMissed(at.toLong()) }
    Function("status") { PhoneSettings(context).status() }
    Function("openSettings") { which: String -> PhoneSettings(appContext.currentActivity ?: context).open(which) }
    Function("isLocked") { AppVisibility.isLocked(context) }
    Function("toBack") { appContext.currentActivity?.let { a -> a.runOnUiThread { a.moveTaskToBack(true) } } != null }
  }
}

class IncomingCallsPackage : Package {
  override fun createApplicationLifecycleListeners(context: Context): List<ApplicationLifecycleListener> = listOf(
    object : ApplicationLifecycleListener {
      override fun onCreate(application: Application) = application.registerActivityLifecycleCallbacks(AppVisibility)
    },
  )

  override fun createReactActivityLifecycleListeners(activityContext: Context): List<ReactActivityLifecycleListener> = listOf(
    object : ReactActivityLifecycleListener {
      override fun onCreate(activity: Activity, savedInstanceState: Bundle?) {
        AppVisibility.use(activity)
        if (savedInstanceState == null) opened(activity, activity.intent)
      }
      override fun onResume(activity: Activity) = AppVisibility.use(activity)
      override fun onNewIntent(intent: Intent): Boolean {
        opened(activityContext, intent)
        return false
      }
    },
  )

  private fun opened(context: Context, intent: Intent?) {
    val what = intent?.getStringExtra(EXTRA_OPEN) ?: return
    // Opened again from the list of recent apps: that is not a new tap
    if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
    if (what == "chat" || what == "chats") return ChatCenter.tapped(context, what, intent.getStringExtra(EXTRA_CHAT).orEmpty(), intent.getLongExtra(EXTRA_TAP, 0))
    if (what != "history") return
    CallCenter.opened = what
    CallCenter.listener?.invoke("opened", "")
  }
}
