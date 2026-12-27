package tech.opossum.push

import android.content.Context

/**
 * Whether someone is signed in: signed out without a connection, the server doesn't know yet and
 * goes on sending. On until the app says otherwise, as an app updated from 1.0.1 never said it.
 */
internal object SignedIn {
  private const val KEY = "signed_in"

  private fun preferences(context: Context) =
    context.getSharedPreferences("opossum-push", Context.MODE_PRIVATE)

  @Synchronized
  fun set(context: Context, signedIn: Boolean) {
    // Written before going on: the app may be stopped right after a sign-out
    preferences(context).edit().putBoolean(KEY, signedIn).commit()
  }

  /** One at a time with `set`: what is shown before it is off can then be dismissed. */
  @Synchronized
  fun ifSignedIn(context: Context, show: () -> Unit) {
    if (preferences(context).getBoolean(KEY, true)) {
      show()
    }
  }
}
