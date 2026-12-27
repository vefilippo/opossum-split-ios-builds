package tech.opossum.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import androidx.annotation.ColorRes
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

/**
 * Draws both widgets from the last answer (B1 calls 23-24, B3b states): signed out → the mark and
 * "Accedi"; no answer yet → a dash; all settled → "Tutto saldato" in plain text; otherwise the
 * total, its word in the money colour, "+ altre valute", the update time and, on 4 x 2, the three
 * biggest balances. Every word comes from the server; only the time is formatted here.
 */
internal object WidgetRenderer {
  private val ROWS = listOf(
    Row(R.id.row1, R.id.row1_divider, R.id.row1_initials, R.id.row1_name, R.id.row1_amount, R.id.row1_word),
    Row(R.id.row2, R.id.row2_divider, R.id.row2_initials, R.id.row2_name, R.id.row2_amount, R.id.row2_word),
    Row(R.id.row3, R.id.row3_divider, R.id.row3_initials, R.id.row3_name, R.id.row3_amount, R.id.row3_word),
  )

  private data class Row(val row: Int, val divider: Int, val initials: Int, val name: Int, val amount: Int, val word: Int)

  private val PROVIDERS = listOf(SmallWidget::class.java, LargeWidget::class.java)

  /** Whether any of our widgets is on the home screen. */
  fun anyPlaced(context: Context): Boolean {
    val manager = AppWidgetManager.getInstance(context)
    return PROVIDERS.any { manager.getAppWidgetIds(ComponentName(context, it)).isNotEmpty() }
  }

  fun updateAll(context: Context) {
    val manager = AppWidgetManager.getInstance(context)
    for ((provider, layout) in listOf(SmallWidget::class.java to R.layout.widget_small, LargeWidget::class.java to R.layout.widget_large)) {
      for (id in manager.getAppWidgetIds(ComponentName(context, provider))) {
        manager.updateAppWidget(id, draw(context, layout, id))
      }
    }
  }

  private fun draw(context: Context, layout: Int, widgetId: Int): RemoteViews {
    val views = RemoteViews(context.packageName, layout)
    val large = layout == R.layout.widget_large
    val session = WidgetStore.session(context)

    if (session == null) {
      views.setViewVisibility(R.id.content, View.GONE)
      views.setViewVisibility(R.id.signed_out, View.VISIBLE)
      val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
      if (launch != null) {
        views.setOnClickPendingIntent(R.id.widget_root, pending(context, launch, widgetId * 10))
      }
      return views
    }

    views.setViewVisibility(R.id.content, View.VISIBLE)
    views.setViewVisibility(R.id.signed_out, View.GONE)
    views.setOnClickPendingIntent(R.id.widget_root, open(context, "balances", widgetId * 10))
    views.setOnClickPendingIntent(R.id.add_button, open(context, "add", widgetId * 10 + 1))

    val payload = WidgetStore.payload(context)
    if (payload == null) {
      views.setTextViewText(R.id.total_amount, "—")
      color(context, views, R.id.total_amount, R.color.widget_muted)
      views.setViewVisibility(R.id.total_word, View.GONE)
      views.setViewVisibility(R.id.other_line, View.GONE)
      views.setViewVisibility(R.id.updated, View.GONE)
      ROWS.forEach { hideRow(views, it) }
      return views
    }

    val labels = payload.optJSONObject("labels") ?: JSONObject()
    if (large) {
      views.setTextViewText(R.id.header_label, labels.optString("title"))
      views.setTextViewText(R.id.total_label, labels.optString("total"))
      views.setTextViewText(R.id.add_label, labels.optString("add"))
    } else {
      views.setTextViewText(R.id.header_label, labels.optString("total"))
      views.setTextViewText(R.id.add_label, labels.optString("addShort"))
    }

    val total = payload.optJSONObject("total") ?: JSONObject()
    val totalText = total.optString("text")
    val totalWord = total.optString("word")
    val kind = total.optString("kind")
    if (totalText.isEmpty()) {
      // All settled up: the word is the headline, in plain text (B3b states)
      views.setViewVisibility(R.id.total_amount, View.VISIBLE)
      views.setTextViewText(R.id.total_amount, totalWord)
      color(context, views, R.id.total_amount, R.color.widget_text)
      views.setTextViewTextSize(R.id.total_amount, TypedValue.COMPLEX_UNIT_SP, 20f)
      views.setViewVisibility(R.id.total_word, View.GONE)
    } else {
      views.setViewVisibility(R.id.total_amount, View.VISIBLE)
      views.setTextViewText(R.id.total_amount, totalText)
      color(context, views, R.id.total_amount, moneyColor(kind))
      views.setTextViewTextSize(R.id.total_amount, TypedValue.COMPLEX_UNIT_SP, 26f)
      views.setViewVisibility(R.id.total_word, if (totalWord.isEmpty()) View.GONE else View.VISIBLE)
      views.setTextViewText(R.id.total_word, totalWord)
      color(context, views, R.id.total_word, moneyColor(kind))
    }

    val other = payload.optString("other")
    views.setViewVisibility(R.id.other_line, if (other.isEmpty() || other == "null") View.GONE else View.VISIBLE)
    views.setTextViewText(R.id.other_line, other)

    val time = timeOf(context, payload.optString("updatedAt"))
    if (time == null) {
      views.setViewVisibility(R.id.updated, View.GONE)
    } else {
      views.setViewVisibility(R.id.updated, View.VISIBLE)
      views.setTextViewText(R.id.updated, labels.optString("updated").replace("{time}", time))
    }

    if (large) {
      val people = payload.optJSONArray("people")
      ROWS.forEachIndexed { index, row ->
        val person = people?.optJSONObject(index)
        if (person == null) {
          hideRow(views, row)
          return@forEachIndexed
        }
        views.setViewVisibility(row.row, View.VISIBLE)
        views.setViewVisibility(row.divider, if (index == 0) View.GONE else View.VISIBLE)
        views.setTextViewText(row.initials, person.optString("initials"))
        views.setTextViewText(row.name, person.optString("name"))
        views.setTextViewText(row.amount, person.optString("text"))
        views.setTextViewText(row.word, person.optString("word"))
        val personColor = moneyColor(person.optString("kind"))
        color(context, views, row.amount, personColor)
        color(context, views, row.word, personColor)
        views.setOnClickPendingIntent(
          row.row,
          open(context, "balances/${person.optInt("friendId")}", widgetId * 10 + 2 + index),
        )
      }
    }
    return views
  }

  private fun hideRow(views: RemoteViews, row: Row) {
    views.setViewVisibility(row.row, View.GONE)
    views.setViewVisibility(row.divider, View.GONE)
  }

  @ColorRes
  private fun moneyColor(kind: String) = when (kind) {
    "owed" -> R.color.widget_owed
    "owe" -> R.color.widget_owe
    else -> R.color.widget_text
  }

  /** Resolved by the home screen on Android 12+, so it follows the phone's light or dark mode. */
  private fun color(context: Context, views: RemoteViews, id: Int, @ColorRes res: Int) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      views.setColorStateList(id, "setTextColor", res)
    } else {
      views.setTextColor(id, ContextCompat.getColor(context, res))
    }
  }

  private fun timeOf(context: Context, iso: String): String? = try {
    val parser = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSSX", Locale.US)
    parser.timeZone = TimeZone.getTimeZone("UTC")
    parser.parse(iso)?.let { android.text.format.DateFormat.getTimeFormat(context).format(it) }
  } catch (_: Exception) {
    null
  }

  /** The app's own links: the dev variant has its own scheme. */
  private fun open(context: Context, path: String, requestCode: Int): PendingIntent {
    val scheme = if (context.packageName.endsWith(".dev")) "opossumsplitdev" else "opossumsplit"
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("$scheme://$path"))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return pending(context, intent, requestCode)
  }

  private fun pending(context: Context, intent: Intent, requestCode: Int) =
    PendingIntent.getActivity(
      context,
      requestCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
}
