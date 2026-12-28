package pk.blooddonation.calls

import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings

/** What this phone allows now, and the way to the right settings page. For the "Call alerts" checklist in the app. */
internal class PhoneSettings(private val context: Context) {
  private val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  private val maker = "${Build.MANUFACTURER} ${Build.BRAND}".lowercase()

  /** xiaomi | oppo | realme | vivo | infinix | tecno | samsung | huawei | other */
  val brand: String = when {
    listOf("xiaomi", "redmi", "poco").any(maker::contains) -> "xiaomi"
    "realme" in maker -> "realme"
    listOf("oppo", "oneplus").any(maker::contains) -> "oppo"
    listOf("vivo", "iqoo").any(maker::contains) -> "vivo"
    "infinix" in maker -> "infinix"
    listOf("tecno", "itel", "transsion").any(maker::contains) -> "tecno"
    "samsung" in maker -> "samsung"
    listOf("huawei", "honor").any(maker::contains) -> "huawei"
    else -> "other"
  }

  fun status(): Map<String, Any> {
    CallNotifications(context).createChannels()
    val channel = if (Build.VERSION.SDK_INT >= 26) manager.getNotificationChannel(CallNotifications.INCOMING) else null
    return mapOf(
      "brand" to brand,
      "notifications" to manager.areNotificationsEnabled(),
      // Turned down or off by the owner: calls would arrive without a sound or not at all
      "callChannel" to (Build.VERSION.SDK_INT < 26 || (channel != null && channel.importance >= NotificationManager.IMPORTANCE_HIGH)),
      "fullScreen" to (Build.VERSION.SDK_INT < 34 || manager.canUseFullScreenIntent()),
      "battery" to (context.getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(context.packageName),
      // These phones have their own switch. No app can read whether it is on.
      "autoStart" to (autoStart[brand] != null),
      "popups" to (brand == "xiaomi"),
    )
  }

  /** Opens the first page that exists on this phone; at worst the app's own settings page. */
  fun open(which: String): Boolean {
    val own = Uri.parse("package:${context.packageName}")
    val pages: List<Intent> = when (which) {
      "notifications" -> listOf(Intent("android.settings.APP_NOTIFICATION_SETTINGS").putExtra("android.provider.extra.APP_PACKAGE", context.packageName))
      "callChannel" -> listOf(
        Intent("android.settings.CHANNEL_NOTIFICATION_SETTINGS").putExtra("android.provider.extra.APP_PACKAGE", context.packageName)
          .putExtra("android.provider.extra.CHANNEL_ID", CallNotifications.INCOMING),
      )
      "fullScreen" -> listOf(Intent("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT", own))
      "battery" -> listOf(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
      "autoStart" -> autoStart[brand].orEmpty().map { (pkg, page) -> Intent().setComponent(ComponentName(pkg, page)) }
      "popups" -> listOf(Intent("miui.intent.action.APP_PERM_EDITOR").putExtra("extra_pkgname", context.packageName))
      else -> emptyList()
    }
    return (pages + Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, own)).any {
      try {
        context.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
      } catch (e: Exception) {
        false // not on this phone, or closed to other apps in this version
      }
    }
  }

  private companion object {
    private val oppo = listOf(
      "com.coloros.safecenter" to "com.coloros.safecenter.startupapp.StartupAppListActivity",
      "com.coloros.safecenter" to "com.coloros.safecenter.permission.startup.StartupAppListActivity",
      "com.oplus.safecenter" to "com.oplus.safecenter.startupapp.view.StartupAppListActivity",
      "com.oppo.safe" to "com.oppo.safe.permission.startup.StartupAppListActivity",
    )
    private val transsion = listOf(
      "com.transsion.phonemaster" to "com.cyin.himgr.autostart.AutoStartActivity",
      "com.transsion.phonemanager" to "com.itel.autobootmanager.activity.AutoBootMgrActivity",
    )
    val autoStart = mapOf(
      "xiaomi" to listOf("com.miui.securitycenter" to "com.miui.permcenter.autostart.AutoStartManagementActivity"),
      "oppo" to oppo,
      "realme" to oppo,
      "vivo" to listOf(
        "com.vivo.permissionmanager" to "com.vivo.permissionmanager.activity.BgStartUpManagerActivity",
        "com.iqoo.secure" to "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager",
        "com.iqoo.secure" to "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity",
      ),
      "infinix" to transsion,
      "tecno" to transsion,
      "huawei" to listOf(
        "com.huawei.systemmanager" to "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity",
        "com.huawei.systemmanager" to "com.huawei.systemmanager.optimize.process.ProtectActivity",
      ),
    )
  }
}
