package tech.opossum.widget

import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/**
 * Fetches what the widget shows from the server with the app's session (B3b): a new answer is
 * stored and drawn; a refused session signs the widget out; anything else keeps the last numbers
 * and their time, so it stays honest offline (B1 call 24).
 */
class WidgetRefreshWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
  override fun doWork(): Result {
    val context = applicationContext
    if (!WidgetRenderer.anyPlaced(context)) {
      return Result.success()
    }
    val session = WidgetStore.session(context)
    if (session == null) {
      WidgetRenderer.updateAll(context)
      return Result.success()
    }
    try {
      val lang = URLEncoder.encode(session.lang, "UTF-8")
      val connection = URL("${session.apiUrl}/api/mobile/widget?lang=$lang").openConnection() as HttpURLConnection
      connection.connectTimeout = 15_000
      connection.readTimeout = 15_000
      connection.setRequestProperty("Authorization", "Bearer ${session.token}")
      connection.setRequestProperty("Accept", "application/json")
      try {
        when (connection.responseCode) {
          200 -> if (!isStopped) {
            val payload = JSONObject(connection.inputStream.bufferedReader().readText())
            WidgetStore.savePayloadFor(context, session.token, payload)
          }
          // Only the server saying "not signed in": a proxy or portal answering 403 never signs it out
          401 -> WidgetStore.clearIfToken(context, session.token)
          else -> Unit
        }
      } finally {
        connection.disconnect()
      }
    } catch (_: Exception) {
      // Offline or the server is away: the last numbers stay, with their time
    }
    WidgetRenderer.updateAll(context)
    return Result.success()
  }

  companion object {
    private const val WORK = "opossum-widget-refresh"

    fun cancel(context: Context) {
      WorkManager.getInstance(context).cancelUniqueWork(WORK)
    }

    private const val KEEP_ALIVE = "opossum-widget-keep-alive"
    private const val MIN_SYSTEM_INTERVAL_MS = 60_000L

    /**
     * WorkManager switches a receiver off when it has no work left; Android reads that as the app
     * changing and asks every widget to update, which would start another refresh: a loop that
     * makes the widgets flicker. A far-off job that never runs keeps that receiver on.
     */
    private fun keepAlive(context: Context) {
      WorkManager.getInstance(context).enqueueUniqueWork(
        KEEP_ALIVE,
        ExistingWorkPolicy.KEEP,
        OneTimeWorkRequestBuilder<KeepAliveWorker>().setInitialDelay(3650, TimeUnit.DAYS).build(),
      )
    }

    /** Android's own update calls (every 30 minutes, or after a package change) at most once a minute. */
    fun enqueueFromSystem(context: Context) {
      if (System.currentTimeMillis() - WidgetStore.lastRequestAt(context) < MIN_SYSTEM_INTERVAL_MS) {
        return
      }
      enqueue(context)
    }

    fun enqueue(context: Context) {
      // No widget on the home screen: nothing to fetch (B3b final review)
      if (!WidgetRenderer.anyPlaced(context)) {
        return
      }
      keepAlive(context)
      WidgetStore.markRequested(context)
      val request = OneTimeWorkRequestBuilder<WidgetRefreshWorker>()
        .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
        .build()
      WorkManager.getInstance(context)
        .enqueueUniqueWork(WORK, ExistingWorkPolicy.REPLACE, request)
    }
  }
}

/** Never meant to run: see [WidgetRefreshWorker.keepAlive]. */
class KeepAliveWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
  override fun doWork(): Result = Result.success()
}
