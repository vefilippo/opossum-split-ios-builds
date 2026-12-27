package tech.opossum.push

import android.util.Log
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/** Receives Opossum Split's data-only Firebase messages and draws them (B1 call 26). */
class OpossumMessagingService : FirebaseMessagingService() {
  override fun onMessageReceived(message: RemoteMessage) {
    val data = message.data
    if (data["title"].isNullOrEmpty()) {
      return
    }
    SignedIn.ifSignedIn(applicationContext) {
      NotificationDrawer.show(applicationContext, data)
    }
  }

  override fun onNewToken(token: String) {
    Log.i(OpossumPushModule.TAG, "token ready")
    DebugToken.write(applicationContext, token)
    TokenEvents.listener?.invoke(token)
  }
}
