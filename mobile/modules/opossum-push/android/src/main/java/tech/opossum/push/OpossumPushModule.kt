package tech.opossum.push

import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** The app's side of Opossum Split's notifications: token, its refreshes, channel names. */
class OpossumPushModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("OpossumPush")
    Events("onToken")

    OnCreate {
      TokenEvents.listener = { token -> sendEvent("onToken", mapOf("token" to token)) }
    }

    OnDestroy {
      TokenEvents.listener = null
    }

    AsyncFunction("getFcmToken") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null || FirebaseApp.getApps(context).isEmpty()) {
        // No google-services.json in this build: no Firebase, no notifications
        promise.resolve(null)
        return@AsyncFunction
      }
      FirebaseMessaging.getInstance().token
        .addOnSuccessListener { token ->
          Log.i(TAG, "token ready")
          DebugToken.write(context, token)
          promise.resolve(token)
        }
        .addOnFailureListener { error ->
          Log.w(TAG, "no token: ${error.javaClass.simpleName}")
          promise.resolve(null)
        }
    }

    AsyncFunction("ensureChannels") { names: Map<String, String> ->
      val context = appContext.reactContext ?: return@AsyncFunction
      NotificationDrawer.ensureChannels(context, names)
    }

    AsyncFunction("setSignedIn") { signedIn: Boolean ->
      val context = appContext.reactContext ?: return@AsyncFunction
      SignedIn.set(context, signedIn)
    }
  }

  companion object {
    const val TAG = "OpossumPush"
  }
}

/** Token refreshes reach the app while it runs; otherwise it asks again at the next launch. */
internal object TokenEvents {
  @Volatile var listener: ((String) -> Unit)? = null
}
