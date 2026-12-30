package pk.blooddonation.chats

import org.json.JSONArray
import org.json.JSONObject

/** Words of chat notifications, in the language the push says. */
internal class ChatText(val urdu: Boolean) {
  private fun pick(en: String, ur: String) = if (urdu) ur else en

  val channel get() = pick("Chat messages", "چیٹ پیغامات")
  val you get() = pick("You", "آپ")
  val hidden get() = pick("New message", "نیا پیغام")
  fun messages(n: Int) = if (n == 1) hidden else pick("$n new messages", "$n نئے پیغامات")
  fun summary(n: Int, conversations: Int) =
    if (conversations == 1) messages(n) else pick("$n new messages from $conversations conversations", "$conversations گفتگوؤں سے $n نئے پیغامات")
  fun line(kind: String, text: String) = when (kind) {
    "text" -> text.ifEmpty { hidden }
    "image" -> "📷 " + text.ifEmpty { pick("Photo", "تصویر") }
    "location" -> pick("📍 Location", "📍 مقام")
    "service" -> pick("New message about $text", "$text کے بارے میں نیا پیغام")
    else -> hidden
  }
}

/**
 * The unread messages of one conversation, as the server sent them (services/chat/push.js there).
 * It is always the whole picture, so showing one replaces whatever was shown before. `seq` counts
 * up: a smaller one is older news.
 */
internal class ChatPush(
  val key: String, val name: String, val photo: String, val lines: List<Line>, val unread: Int,
  val at: Long, val seq: Long, val alert: Boolean, val urdu: Boolean,
) {
  class Line(val kind: String, val text: String, val at: Long)

  companion object {
    val KEY = Regex("[rso]_[a-f0-9]{24}")

    fun parse(value: (String) -> String?): ChatPush? {
      val key = value("key").orEmpty()
      if (value("type") != "chat_v2" || !KEY.matches(key)) return null
      val lines = runCatching {
        JSONArray(value("lines").orEmpty()).let { a -> List(a.length()) { i -> a.getJSONObject(i).run { Line(optString("k"), optString("t"), optLong("at")) } } }
      }.getOrDefault(emptyList())
      if (lines.isEmpty()) return null
      return ChatPush(
        key, value("name").orEmpty(), value("photo").orEmpty(), lines, maxOf(1, value("unread")?.toIntOrNull() ?: 1),
        value("at")?.toLongOrNull() ?: lines.last().at, value("seq")?.toLongOrNull() ?: return null, value("alert") != "0", value("lang") == "ur",
      )
    }

    fun parse(json: JSONObject) = parse { name -> json.optString(name).ifEmpty { null } }
  }
}
