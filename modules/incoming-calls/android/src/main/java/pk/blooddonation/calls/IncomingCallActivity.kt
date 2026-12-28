package pk.blooddonation.calls

import android.Manifest
import android.animation.ObjectAnimator
import android.animation.PropertyValuesHolder
import android.animation.ValueAnimator
import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowManager
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.lang.ref.WeakReference

/**
 * The incoming call screen: over the app, over the lock screen, and from the notification. It is
 * native so that it appears at once and works while the app itself is closed. It follows the
 * colours, language and direction chosen in the app, like src/calls/ui/CallScreen.tsx.
 */
class IncomingCallActivity : Activity() {
  private lateinit var store: CallStore
  private lateinit var text: CallText
  private lateinit var look: Look
  private lateinit var avatar: FrameLayout
  private lateinit var name: TextView
  private lateinit var status: TextView
  private lateinit var buttons: LinearLayout
  private val ringer by lazy { Ringer(this) }
  private var callId = ""
  private var answering = false
  private var pulse: ObjectAnimator? = null

  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    CallCenter.use(this)
    store = CallStore(this)
    text = CallText(store.urdu)
    look = Look(store.dark)
    showOverLock()
    setContentView(build())
    CallCenter.screen = WeakReference(this)
    open(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    open(intent)
  }

  private fun open(intent: Intent) {
    callId = intent.getStringExtra(EXTRA_CALL).orEmpty()
    val call = CallCenter.ringing?.takeIf { it.id == callId } ?: return over(callId, "over")
    answering = false
    show(call)
    say(text.incoming)
    buttons.visibility = View.VISIBLE
    if (!call.notified && !call.silenced) ringer.start()
    if (intent.action == ACTION_ANSWER) answer()
  }

  internal fun show(call: RingingCall) {
    if (call.id != callId) return
    name.text = call.name.ifEmpty { text.someone }
    avatar.removeAllViews()
    val picture = call.picture
    avatar.addView(
      if (picture != null) ImageView(this).apply { setImageDrawable(BitmapDrawable(resources, CallNotifications.round(picture))) }
      else label(call.name.trim().take(1).uppercase().ifEmpty { "•" }, 44f, look.teal, true).apply { gravity = Gravity.CENTER; importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO },
      FrameLayout.LayoutParams(-1, -1),
    )
  }

  // ---- decisions ---------------------------------------------------------------------------------

  private fun reject() {
    if (answering) return
    CallCenter.reject(this, callId)
  }

  private fun answer() {
    if (answering || CallCenter.ringing?.id != callId) return
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return askMicrophone()
    answering = true
    ringer.stop()
    buttons.visibility = View.INVISIBLE
    say(text.connecting)
    CallCenter.answer(callId) { result ->
      when (result) {
        "answered" -> close()
        "offline" -> {
          answering = false
          buttons.visibility = View.VISIBLE
          say(text.offline)
        }
        else -> over(callId, result)
      }
    }
  }

  /** Asked for here only when someone answers without having allowed it; the call keeps waiting. */
  private fun askMicrophone() {
    ringer.stop()
    CallCenter.silence()
    val ask = { requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 1) }
    val keyguard = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    // Android shows the question only on an unlocked phone
    if (keyguard.isKeyguardLocked && Build.VERSION.SDK_INT >= 26) {
      keyguard.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {
        override fun onDismissSucceeded() = ask()
      })
    } else ask()
  }

  override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray) {
    if (results.firstOrNull() == PackageManager.PERMISSION_GRANTED) answer()
    else if (results.isNotEmpty()) say(text.microphone)
  }

  /** The call can't be answered any more. */
  internal fun over(id: String, reason: String) {
    if (id != callId || isFinishing) return
    ringer.stop()
    if (reason == "rejected") return close()
    buttons.visibility = View.INVISIBLE
    say(if (reason == "elsewhere" || reason == "answered") text.elsewhere else text.over)
    CallCenter.main.postDelayed({ if (id == callId) close() }, 1600)
  }

  private fun close() {
    ringer.stop()
    if (!isFinishing) finishAndRemoveTask()
  }

  private fun say(words: String) {
    status.text = words
  }

  // ---- the screen around it ------------------------------------------------------------------------

  override fun onResume() {
    super.onResume()
    if (Build.VERSION.SDK_INT < 26 || ValueAnimator.areAnimatorsEnabled()) pulse?.start()
  }

  override fun onStop() {
    super.onStop()
    pulse?.cancel()
    ringer.stop()
    // Left without a decision (Home, another app, screen off): it goes on ringing as a notification
    val call = CallCenter.ringing ?: return
    if (call.id == callId && !answering && !call.notified && !isChangingConfigurations) {
      CallCenter.notifyRinging()
      finish()
    }
  }

  override fun onDestroy() {
    if (CallCenter.screen?.get() === this) CallCenter.screen = null
    ringer.stop()
    super.onDestroy()
  }

  /** Volume keys make it quiet, as for an ordinary call. */
  override fun onKeyDown(code: Int, event: KeyEvent?): Boolean {
    if (code == KeyEvent.KEYCODE_VOLUME_DOWN || code == KeyEvent.KEYCODE_VOLUME_UP) {
      if (!answering && CallCenter.ringing?.silenced == false) {
        ringer.stop()
        CallCenter.silence()
        return true
      }
    }
    return super.onKeyDown(code, event)
  }

  @Suppress("DEPRECATION")
  private fun showOverLock() {
    if (Build.VERSION.SDK_INT >= 27) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    } else window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
    window.statusBarColor = Color.TRANSPARENT
    window.navigationBarColor = Color.TRANSPARENT
    var bars = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
    if (!look.dark) bars = bars or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or (if (Build.VERSION.SDK_INT >= 26) View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR else 0)
    window.decorView.systemUiVisibility = bars
  }

  // ---- layout ----------------------------------------------------------------------------------------

  private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

  private fun label(words: String, size: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
    this.text = words
    setTextColor(color)
    setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
    if (bold) typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
    gravity = Gravity.CENTER
    includeFontPadding = true
  }

  private fun circle(fill: Int, stroke: Int = 0, width: Int = 0) = GradientDrawable().apply {
    shape = GradientDrawable.OVAL
    setColor(fill)
    if (width > 0) setStroke(width, stroke)
  }

  @Suppress("DEPRECATION")
  private fun build(): View {
    val short = resources.configuration.screenHeightDp < 640
    val size = dp(if (short) 104 else 132)
    val gap = dp(if (short) 14 else 22)

    val rings = FrameLayout(this)
    for (n in 2 downTo 1) rings.addView(
      View(this).apply { background = circle(Color.TRANSPARENT, look.teal, dp(2)); alpha = if (n == 1) 0.5f else 0.3f },
      FrameLayout.LayoutParams(size + 2 * n * gap, size + 2 * n * gap, Gravity.CENTER),
    )
    avatar = FrameLayout(this).apply { background = circle(look.surface) }
    rings.addView(avatar, FrameLayout.LayoutParams(size, size, Gravity.CENTER))
    pulse = ObjectAnimator.ofPropertyValuesHolder(rings, PropertyValuesHolder.ofFloat(View.SCALE_X, 1f, 1.05f), PropertyValuesHolder.ofFloat(View.SCALE_Y, 1f, 1.05f)).apply {
      duration = 900
      repeatMode = ValueAnimator.REVERSE
      repeatCount = ValueAnimator.INFINITE
    }

    name = label("", 28f, look.ink, true).apply { maxLines = 2; ellipsize = TextUtils.TruncateAt.END }
    status = label("", 16f, look.text2).apply { accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_ASSERTIVE }
    val middle = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      addView(rings, LinearLayout.LayoutParams(size + 4 * gap, size + 4 * gap))
      addView(name, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(if (short) 12 else 26) })
      addView(status, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
    }
    // Scrolls when very large text does not fit
    val scroll = ScrollView(this).apply {
      isFillViewport = true
      isVerticalScrollBarEnabled = false
      addView(middle, FrameLayout.LayoutParams(-1, -1))
    }

    buttons = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      addView(button(text.reject, look.red, true) { reject() }, LinearLayout.LayoutParams(0, -2, 1f))
      addView(button(text.accept, look.green, false) { answer() }, LinearLayout.LayoutParams(0, -2, 1f))
    }

    return LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      layoutDirection = if (store.urdu) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
      background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(look.glow, look.canvas, look.canvas))
      addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
      addView(buttons, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(12) })
      val side = dp(20)
      val end = dp(if (short) 16 else 36)
      setPadding(side, dp(16), side, end)
      setOnApplyWindowInsetsListener { v, insets ->
        val (top, bottom) = if (Build.VERSION.SDK_INT >= 30) insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()).let { it.top to it.bottom }
        else insets.systemWindowInsetTop to insets.systemWindowInsetBottom
        v.setPadding(side, dp(16) + top, side, end + bottom)
        insets
      }
    }
  }

  private fun button(words: String, color: Int, down: Boolean, press: () -> Unit) = LinearLayout(this).apply {
    orientation = LinearLayout.VERTICAL
    gravity = Gravity.CENTER_HORIZONTAL
    val face = View(context).apply {
      background = RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), android.graphics.drawable.LayerDrawable(arrayOf(circle(color), Handset(down, dp(30)))), null)
      contentDescription = words
      isFocusable = true
      setOnClickListener { press() }
      accessibilityDelegate = object : View.AccessibilityDelegate() {
        override fun onInitializeAccessibilityNodeInfo(host: View, info: AccessibilityNodeInfo) {
          super.onInitializeAccessibilityNodeInfo(host, info)
          info.className = "android.widget.Button"
        }
      }
    }
    addView(face, LinearLayout.LayoutParams(dp(74), dp(74)))
    addView(label(words, 15f, look.text2, true).apply { importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) })
  }

  /** The app's colours (src/theme/redesign.ts). */
  private class Look(val dark: Boolean) {
    private fun of(light: String, night: String) = Color.parseColor(if (dark) night else light)
    val glow = of("#D3F4ED", "#0E2A26")
    val canvas = of("#F1FAF7", "#06100F")
    val surface = of("#FFFFFF", "#12201E")
    val ink = of("#122C28", "#EAF5F2")
    val text2 = of("#4A625D", "#A9BFBA")
    val teal = of("#0A7A66", "#4FD1B5")
    // The same in both modes, so that the white symbol stays clear
    val red = Color.parseColor("#C4223B")
    val green = Color.parseColor("#0A7A66")
  }

  /** A telephone receiver, laid down for Reject. */
  private class Handset(private val down: Boolean, private val size: Int) : Drawable() {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
    private val shape = Path().apply {
      moveTo(6.62f, 10.79f)
      rCubicTo(1.44f, 2.83f, 3.76f, 5.14f, 6.59f, 6.59f)
      rLineTo(2.2f, -2.2f)
      rCubicTo(0.27f, -0.27f, 0.67f, -0.36f, 1.02f, -0.24f)
      rCubicTo(1.12f, 0.37f, 2.33f, 0.57f, 3.57f, 0.57f)
      rCubicTo(0.55f, 0f, 1f, 0.45f, 1f, 1f)
      lineTo(21f, 20f)
      rCubicTo(0f, 0.55f, -0.45f, 1f, -1f, 1f)
      rCubicTo(-9.39f, 0f, -17f, -7.61f, -17f, -17f)
      rCubicTo(0f, -0.55f, 0.45f, -1f, 1f, -1f)
      rLineTo(3.5f, 0f)
      rCubicTo(0.55f, 0f, 1f, 0.45f, 1f, 1f)
      rCubicTo(0f, 1.25f, 0.2f, 2.45f, 0.57f, 3.57f)
      rCubicTo(0.11f, 0.35f, 0.03f, 0.74f, -0.25f, 1.02f)
      close()
    }

    override fun draw(canvas: Canvas) {
      val m = Matrix().apply {
        setTranslate(-12f, -12f)
        if (down) postRotate(135f)
        postScale(size / 24f, size / 24f)
        postTranslate(bounds.exactCenterX(), bounds.exactCenterY())
      }
      canvas.drawPath(Path(shape).apply { transform(m) }, paint)
    }
    override fun setAlpha(alpha: Int) { paint.alpha = alpha }
    override fun setColorFilter(filter: ColorFilter?) { paint.colorFilter = filter }
    @Deprecated("Deprecated in Java")
    override fun getOpacity() = PixelFormat.TRANSLUCENT
  }

  companion object {
    internal fun intent(context: Context, action: String, id: String): Intent =
      Intent(context, IncomingCallActivity::class.java).setAction(action).putExtra(EXTRA_CALL, id)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_USER_ACTION)
  }
}

/** Sound and vibration while the screen itself rings (no notification is up), as the phone's ring mode says. */
private class Ringer(private val context: Context) {
  private var player: MediaPlayer? = null
  private var vibrator: Vibrator? = null

  @Suppress("DEPRECATION")
  fun start() {
    if (player != null || vibrator != null) return
    val mode = (context.getSystemService(Context.AUDIO_SERVICE) as AudioManager).ringerMode
    if (mode == AudioManager.RINGER_MODE_SILENT) return
    vibrator = (context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator)?.apply {
      if (Build.VERSION.SDK_INT >= 26) vibrate(VibrationEffect.createWaveform(CallNotifications.VIBRATION, 0)) else vibrate(CallNotifications.VIBRATION, 0)
    }
    if (mode != AudioManager.RINGER_MODE_NORMAL) return
    player = try {
      MediaPlayer().apply {
        setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
        setDataSource(context, Uri.parse("android.resource://${context.packageName}/raw/ringtone"))
        isLooping = true
        setOnPreparedListener { it.start() }
        prepareAsync()
      }
    } catch (e: Exception) {
      null
    }
  }

  fun stop() {
    player?.release()
    player = null
    vibrator?.cancel()
    vibrator = null
  }
}
