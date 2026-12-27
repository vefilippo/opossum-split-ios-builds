package tech.opossum.widget

import android.content.Context
import org.json.JSONObject
import java.io.File

/**
 * The session the app handed over and the server's last answer, in the app's no-backup folder:
 * never copied to a backup, and cleared together at sign-out (B3 spec, section 2).
 */
internal object WidgetStore {
  data class Session(val token: String, val apiUrl: String, val lang: String)

  private fun file(context: Context) = File(context.noBackupFilesDir, "opossum-widget.json")

  @Synchronized
  private fun read(context: Context): JSONObject =
    try {
      JSONObject(file(context).readText())
    } catch (_: Exception) {
      JSONObject()
    }

  @Synchronized
  private fun write(context: Context, json: JSONObject) {
    file(context).writeText(json.toString())
  }

  fun session(context: Context): Session? {
    val json = read(context)
    val token = json.optString("token")
    if (token.isEmpty()) {
      return null
    }
    return Session(token, json.optString("apiUrl"), json.optString("lang", "en"))
  }

  /** A new person or a sign-out never keeps the previous person's numbers. */
  @Synchronized
  fun setSession(context: Context, session: Session?) {
    val previous = session(context)
    val json = if (session == null || previous?.token != session.token) JSONObject() else read(context)
    if (session != null) {
      json.put("token", session.token).put("apiUrl", session.apiUrl).put("lang", session.lang)
    }
    write(context, json)
  }

  fun payload(context: Context): JSONObject? = read(context).optJSONObject("payload")

  private fun prefs(context: Context) =
    context.getSharedPreferences("opossum-widget-timing", Context.MODE_PRIVATE)

  /** When a refresh was last asked for: no money in it, only a time. */
  fun lastRequestAt(context: Context) = prefs(context).getLong("lastRequestAt", 0L)

  fun markRequested(context: Context) {
    prefs(context).edit().putLong("lastRequestAt", System.currentTimeMillis()).apply()
  }

  /**
   * Saves an answer only if the session it was asked with is still the current one: a refresh
   * started before a sign-out or a switch to another person never lands on the next one.
   */
  @Synchronized
  fun savePayloadFor(context: Context, token: String, payload: JSONObject) {
    val json = read(context)
    if (json.optString("token") == token) {
      write(context, json.put("payload", payload))
    }
  }

  /** Forgets a session the server refused, unless the app has handed over another meanwhile. */
  @Synchronized
  fun clearIfToken(context: Context, token: String) {
    if (read(context).optString("token") == token) {
      write(context, JSONObject())
    }
  }
}
