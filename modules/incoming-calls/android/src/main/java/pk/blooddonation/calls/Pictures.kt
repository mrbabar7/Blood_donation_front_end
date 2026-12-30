package pk.blooddonation.calls

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Shader
import android.graphics.Typeface
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * Profile photos for notifications. They are kept on the phone, small, so that a notification
 * about someone seen before has the photo at once and never waits for the network.
 */
internal object Pictures {
  private const val SIZE = 384
  private const val KEEP = 60
  private const val MAX_BYTES = 6_000_000

  private fun folder(context: Context) = File(context.cacheDir, "notification-photos")
  private fun file(context: Context, url: String): File {
    val name = MessageDigest.getInstance("SHA-256").digest(url.toByteArray()).joinToString("") { "%02x".format(it) }
    return File(folder(context), name)
  }

  fun stored(context: Context, url: String): Bitmap? =
    if (!url.startsWith("https://")) null else runCatching { BitmapFactory.decodeFile(file(context, url).path) }.getOrNull()

  /** From the phone, or else from the network. Not on the main thread. */
  fun load(context: Context, url: String): Bitmap? {
    if (!url.startsWith("https://")) return null
    return stored(context, url) ?: download(url)?.also { save(context, url, it) }
  }

  fun save(context: Context, url: String, picture: Bitmap) {
    runCatching {
      val target = file(context, url)
      folder(context).mkdirs()
      val part = File.createTempFile("part", null, folder(context))
      part.outputStream().use { picture.compress(Bitmap.CompressFormat.JPEG, 88, it) }
      part.renameTo(target)
      folder(context).listFiles()?.sortedByDescending { it.lastModified() }?.drop(KEEP)?.forEach { it.delete() }
    }
  }

  /** Signed out: nobody's face stays behind. */
  fun clear(context: Context) { folder(context).deleteRecursively() }

  private fun download(url: String): Bitmap? = try {
    val http = (URL(url).openConnection() as HttpURLConnection).apply { connectTimeout = 4000; readTimeout = 4000 }
    try {
      val bytes = http.inputStream.use { input ->
        val out = ByteArrayOutputStream()
        val part = ByteArray(16_384)
        while (true) {
          val n = input.read(part)
          if (n < 0) break
          out.write(part, 0, n)
          if (out.size() > MAX_BYTES) return null
        }
        out.toByteArray()
      }
      val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeByteArray(bytes, 0, bytes.size, size)
      BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = maxOf(1, minOf(size.outWidth, size.outHeight) / SIZE) })
    } finally {
      http.disconnect()
    }
  } catch (e: Exception) {
    null
  }

  fun round(source: Bitmap): Bitmap {
    val size = minOf(source.width, source.height)
    val out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val square = Bitmap.createBitmap(source, (source.width - size) / 2, (source.height - size) / 2, size, size)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = BitmapShader(square, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP) }
    Canvas(out).drawCircle(size / 2f, size / 2f, size / 2f, paint)
    return out
  }

  /** For someone without a photo: their first letter in the app's colour. */
  fun letter(name: String): Bitmap {
    val size = 192
    val out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(out)
    canvas.drawCircle(size / 2f, size / 2f, size / 2f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#0A7A66") })
    val trimmed = name.trim()
    val first = if (trimmed.isEmpty()) "•" else String(Character.toChars(trimmed.codePointAt(0))).uppercase()
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      textSize = size * 0.46f
      textAlign = Paint.Align.CENTER
      typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
    }
    canvas.drawText(first, size / 2f, size / 2f - (paint.ascent() + paint.descent()) / 2, paint)
    return out
  }

  /** What to show for a person now: always something, never waiting. */
  fun face(picture: Bitmap?, name: String): Bitmap = picture?.let(::round) ?: letter(name)
}
