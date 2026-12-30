package pk.blooddonation.calls

import android.content.Context
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONObject

/** The few backend routes that notifications of calls and chats need. The backend decides everything; see services/callDevices.js there. */
internal class CallApi(context: Context) {
  /** `status` 0: the server was not reached. */
  class Answer(val status: Int, val body: JSONObject) {
    val ok get() = status in 200..299
    /** Asking again can help. */
    val retry get() = status == 0 || status == 408 || status == 429 || status >= 500
    val call: JSONObject? get() = body.optJSONObject("call")
  }

  private val store = CallStore(context)

  val ready get() = store.api.isNotEmpty() && store.key != null

  /**
   * This phone rings: marks it so for the caller and returns the state of the call. `after` and
   * `since` are how long ago, in ms, for the backend's timing log.
   */
  fun ringing(id: String, after: Long?, since: Long, via: String) =
    post("/calls/$id/ringing", JSONObject().apply { if (after != null) put("after", after).put("since", since).put("via", via) }, 2500)
  fun accept(id: String) = insist { post("/calls/$id/accept", null, 5000) }
  fun decline(id: String) = insist { post("/calls/$id/decline", null, 4000) }
  fun end(id: String) = insist { post("/calls/$id/end", null, 4000) }
  /** The chat notifications this phone should have now. */
  fun chats() = request("GET", "/chats/notifications", null, 2500)
  fun chatDelivered(key: String) = post("/chats/$key/delivered", null, 4000)
  fun missedSeen(before: Long) = insist { post("/calls/missed/seen", JSONObject().put("before", before), 4000) }

  private fun insist(send: () -> Answer): Answer {
    var answer = send()
    for (wait in RETRY_MS) {
      if (!answer.retry) return answer
      Thread.sleep(wait)
      answer = send()
    }
    return answer
  }

  private fun post(path: String, body: JSONObject?, timeoutMs: Int) = request("POST", path, body ?: JSONObject(), timeoutMs)

  private fun request(how: String, path: String, body: JSONObject?, timeoutMs: Int): Answer {
    val key = store.key ?: return Answer(401, JSONObject())
    var http: HttpURLConnection? = null
    return try {
      http = (URL(store.api + path).openConnection() as HttpURLConnection).apply {
        requestMethod = how
        connectTimeout = timeoutMs
        readTimeout = timeoutMs
        useCaches = false
        setRequestProperty("X-Call-Key", key)
        if (body != null) {
          doOutput = true
          setRequestProperty("Content-Type", "application/json")
          outputStream.use { it.write(body.toString().toByteArray()) }
        }
      }
      val status = http.responseCode
      if (http.date > 0) store.serverIsNow(http.date)
      val text = (if (status < 400) http.inputStream else http.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
      Answer(status, runCatching { JSONObject(text) }.getOrDefault(JSONObject()))
    } catch (e: Exception) {
      Answer(0, JSONObject())
    } finally {
      http?.disconnect()
    }
  }

  companion object {
    internal var RETRY_MS = longArrayOf(500, 1200)
  }
}
