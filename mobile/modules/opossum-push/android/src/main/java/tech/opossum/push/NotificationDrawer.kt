package tech.opossum.push

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray

/**
 * Draws one Opossum Split notification from the server's data, as approved in B1 (call 26 and the
 * B3 additions): the one-colour small Split mark, plum, the person's initials as the large icon,
 * Apri / Salda buttons, our own lock-screen line, stacked by group. Formats nothing: every word
 * and amount arrives written in the device's language.
 */
internal object NotificationDrawer {
  private const val PLUM = 0xFF3B1F3A.toInt()
  private const val FUR = 0xFFF3EADF.toInt()
  private val CHANNELS = listOf("expenses", "repeating", "payments", "groups", "feedback")

  fun ensureChannels(context: Context, names: Map<String, String>) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      return
    }
    val manager = context.getSystemService(NotificationManager::class.java)
    for (id in CHANNELS) {
      val name = names[id] ?: continue
      val existing = manager.getNotificationChannel(id)
      if (existing != null) {
        // Renaming keeps what the person chose (importance, sound): only the name follows the app
        existing.name = name
        manager.createNotificationChannel(existing)
      } else {
        manager.createNotificationChannel(channel(id, name))
      }
    }
  }

  private fun channel(id: String, name: String) =
    NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH).apply {
      lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
    }

  fun show(context: Context, data: Map<String, String>) {
    val channelId = data["channel"]?.takeIf { it in CHANNELS } ?: "expenses"
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = context.getSystemService(NotificationManager::class.java)
      if (manager.getNotificationChannel(channelId) == null) {
        manager.createNotificationChannel(channel(channelId, data["channelName"] ?: channelId))
      }
    }
    val manager = NotificationManagerCompat.from(context)
    if (!manager.areNotificationsEnabled()) {
      return
    }

    val title = data["title"] ?: return
    val body = data["body"].orEmpty()
    val groupKey = data["groupKey"] ?: "opossum"
    val appName = context.applicationInfo.loadLabel(context.packageManager).toString()
    val smallIcon = smallIcon(context)
    val id = (System.currentTimeMillis() and 0x7fffffff).toInt()

    val lockScreen = NotificationCompat.Builder(context, channelId)
      .setSmallIcon(smallIcon)
      .setColor(PLUM)
      .setContentTitle(appName)
      .setContentText(data["publicText"].orEmpty())
      .build()

    val builder = NotificationCompat.Builder(context, channelId)
      .setSmallIcon(smallIcon)
      .setColor(PLUM)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setLargeIcon(initialsIcon(context, data["initials"].orEmpty()))
      .setContentIntent(open(context, data["url"] ?: "/", id))
      .setAutoCancel(true)
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setPublicVersion(lockScreen)
      .setGroup(groupKey)
      .setPriority(NotificationCompat.PRIORITY_HIGH)

    actions(data["actions"]).forEachIndexed { index, (label, url) ->
      builder.addAction(0, label, open(context, url, id * 4 + index + 1))
    }

    val summary = NotificationCompat.Builder(context, channelId)
      .setSmallIcon(smallIcon)
      .setColor(PLUM)
      .setContentTitle(appName)
      .setContentText(data["publicText"].orEmpty())
      .setGroup(groupKey)
      .setGroupSummary(true)
      .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
      .setAutoCancel(true)
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setPublicVersion(lockScreen)
      .build()

    try {
      manager.notify(id, builder.build())
      manager.notify(groupKey.hashCode(), summary)
    } catch (_: SecurityException) {
      // Notification permission taken away meanwhile
    }
  }

  private fun actions(json: String?): List<Pair<String, String>> = try {
    val array = JSONArray(json ?: "[]")
    (0 until array.length()).map { index ->
      val action = array.getJSONObject(index)
      action.getString("label") to action.getString("url")
    }
  } catch (_: Exception) {
    emptyList()
  }

  /** Opens the app at a route: `opossumsplit://expenses/…` (the dev variant has no push). */
  private fun open(context: Context, url: String, requestCode: Int): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("opossumsplit:/" + if (url.startsWith("/")) url else "/$url"))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(
      context,
      requestCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  /** The one-colour small Split mark (generated by expo-notifications' `icon`), else the app icon. */
  private fun smallIcon(context: Context): Int {
    val id = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
    return if (id != 0) id else context.applicationInfo.icon
  }

  /** The person's initials on a fur circle, plum letters, like the app's avatars. */
  private fun initialsIcon(context: Context, initials: String): Bitmap {
    val size = (64 * context.resources.displayMetrics.density).toInt()
    val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    paint.color = FUR
    canvas.drawCircle(size / 2f, size / 2f, size / 2f, paint)
    paint.color = PLUM
    paint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
    paint.textSize = size * 0.36f
    paint.textAlign = Paint.Align.CENTER
    val y = size / 2f - (paint.descent() + paint.ascent()) / 2f
    canvas.drawText(initials.take(2), size / 2f, y, paint)
    return bitmap
  }
}
