package pk.blooddonation.calls

import java.net.InetAddress
import java.net.ServerSocket
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch

/** Answers like the backend; `answers` changes one route, by the end of its path. */
internal class Backend {
  val seen = CopyOnWriteArrayList<String>()
  val bodies = CopyOnWriteArrayList<String>()
  val answers = ConcurrentHashMap<String, Pair<Int, String>>()
  private var gate = CountDownLatch(0)
  private val socket = ServerSocket(0, 20, InetAddress.getByName("127.0.0.1"))
  val url = "http://127.0.0.1:${socket.localPort}"

  /** Requests wait until `release`. */
  fun hold() { gate = CountDownLatch(1) }
  fun release() = gate.countDown()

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
          bodies += String(CharArray(length) { input.read().toChar() })
          gate.await()
          seen += "$method $path $key"
          val (status, body) = answers[path.substringAfterLast('/')] ?: (200 to """{"call":{"ringing":true,"remainingMs":30000,"peer":{"name":"Ali Raza"}}}""")
          s.getOutputStream().write("HTTP/1.1 $status X\r\nContent-Length: ${body.toByteArray().size}\r\nConnection: close\r\n\r\n$body".toByteArray())
        }
      }
    }.apply { isDaemon = true }.start()
  }

  fun close() { release(); socket.close() }
}
