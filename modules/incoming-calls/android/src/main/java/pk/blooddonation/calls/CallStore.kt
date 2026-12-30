package pk.blooddonation.calls

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** What notifications of calls and chats need while the app's JavaScript is not running. */
internal class CallStore(context: Context) {
  private val prefs: SharedPreferences = context.applicationContext.getSharedPreferences("incoming_calls", Context.MODE_PRIVATE)

  var api: String
    get() = prefs.getString("api", "").orEmpty()
    set(v) = prefs.edit().putString("api", v.trimEnd('/')).apply()
  var urdu: Boolean
    get() = prefs.getBoolean("urdu", false)
    set(v) = prefs.edit().putBoolean("urdu", v).apply()
  var dark: Boolean
    get() = prefs.getBoolean("dark", false)
    set(v) = prefs.edit().putBoolean("dark", v).apply()

  /** The login session this phone rings for, or empty when signed out. */
  val session: String get() = prefs.getString("session", "").orEmpty()

  /** The key that answers and rejects calls. Encrypted with a key that never leaves the phone's keystore. */
  val key: String? get() = prefs.getString("key", null)?.let { cipher.open(it) }

  fun signIn(session: String, key: String): Boolean {
    val sealed = cipher.seal(key)
    // Also without a usable key this phone is signed in, and gets its notifications
    prefs.edit().putString("session", session).putString("key", sealed).commit()
    return sealed != null
  }

  fun signOut() {
    prefs.edit().remove("session").remove("key").remove("ended").remove("missedAt").commit()
  }

  /** Calls that are over or answered here: a late or repeated push never rings for them again. */
  fun isOver(callId: String) = callId in over()
  fun markOver(callId: String) {
    if (isOver(callId)) return
    prefs.edit().putString("ended", (over() + callId).takeLast(30).joinToString(",")).apply()
  }
  private fun over() = prefs.getString("ended", "").orEmpty().split(",").filter { it.isNotEmpty() }

  /** Time of the newest missed calls summary handled here. An older one that arrives late is ignored. */
  var missedAt: Long
    get() = prefs.getLong("missedAt", 0)
    set(v) = prefs.edit().putLong("missedAt", v).apply()

  /** The backend answered with this time. The phone's own clock may be wrong. */
  fun serverIsNow(at: Long) {
    val offset = at - System.currentTimeMillis()
    // Its clock counts in whole seconds, so small differences mean nothing
    if (kotlin.math.abs(offset - prefs.getLong("clock", 0)) > 2000) prefs.edit().putLong("clock", offset).apply()
  }
  /** How long ago, in ms, the backend sent something. Below 0: this phone's clock is not known well enough. */
  fun ageOf(sentAt: Long) = System.currentTimeMillis() + prefs.getLong("clock", 0) - sentAt

  internal interface Sealer {
    fun seal(plain: String): String?
    fun open(sealed: String): String?
  }

  companion object {
    /** Replaced in tests, which have no Android keystore. */
    internal var cipher: Sealer = KeystoreSealer
  }
}

private object KeystoreSealer : CallStore.Sealer {
  private const val ALIAS = "incoming_calls_key"
  private const val MODE = "AES/GCM/NoPadding"

  private fun key(): SecretKey {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
      init(
        KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build(),
      )
      generateKey()
    }
  }

  override fun seal(plain: String): String? = try {
    val c = Cipher.getInstance(MODE).apply { init(Cipher.ENCRYPT_MODE, key()) }
    Base64.encodeToString(c.iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(c.doFinal(plain.toByteArray()), Base64.NO_WRAP)
  } catch (e: Exception) {
    null // the phone's keystore is not usable: the app answers through its normal login instead
  }

  override fun open(sealed: String): String? = try {
    val (iv, data) = sealed.split(":").map { Base64.decode(it, Base64.NO_WRAP) }
    val c = Cipher.getInstance(MODE).apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, iv)) }
    String(c.doFinal(data))
  } catch (e: Exception) {
    null
  }
}
