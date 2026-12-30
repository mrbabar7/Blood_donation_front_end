package pk.blooddonation.chats

import android.content.Context
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** The JavaScript side is modules/incoming-calls/chats.ts. */
class ChatNotificationsModule : Module() {
  private val context: Context get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("ChatNotifications")
    Events("onOpened")

    OnCreate { ChatCenter.listener = { sendEvent("onOpened") } }
    OnDestroy {
      ChatCenter.listener = null
      ChatCenter.screen("", false)
    }

    Function("screen") { activeKey: String, bannerLive: Boolean -> ChatCenter.screen(activeKey, bannerLive) }
    Function("read") { key: String, at: Double -> ChatCenter.read(context, key, at.toLong()) }
    Function("shown") { ChatNotifications(context).shown().associate { it.key to it.seq.toDouble() } }
    Function("drop") { old: Map<String, Double> -> ChatCenter.drop(context, old.mapValues { it.value.toLong() }) }
    Function("clear") { ChatCenter.clear(context) }
    Function("takeOpened") { ChatCenter.takeOpened() }
  }
}
