package tech.opossum.push

import android.content.Context
import android.content.pm.PackageManager
import java.io.File

/**
 * Test builds only (OPOSSUM_PUSH_DEBUG=1 adds the meta-data): writes the token where adb can read
 * it, so a test notification can be sent from the owner's PC. Never in a build for friends.
 */
internal object DebugToken {
  private const val META = "tech.opossum.push.DEBUG_TOKEN_FILE"

  fun write(context: Context, token: String) {
    val enabled = try {
      context.packageManager
        .getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
        .metaData?.get(META)?.toString() == "true"
    } catch (_: Exception) {
      false
    }
    if (!enabled) {
      return
    }
    val dir = context.getExternalFilesDir(null) ?: return
    File(dir, "fcm-token.txt").writeText(token)
  }
}
