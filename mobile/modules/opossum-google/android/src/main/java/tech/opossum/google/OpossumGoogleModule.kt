package tech.opossum.google

import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import androidx.credentials.exceptions.GetCredentialUnsupportedException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Google sign-in with the phone's account picker (B3c). Returns `{ idToken }` or
 * `{ error: cancelled | unavailable | failed }`; never throws, so the app decides (googleNative.ts).
 */
class OpossumGoogleModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("OpossumGoogle")

    AsyncFunction("getGoogleIdToken") Coroutine { serverClientId: String ->
      val activity = appContext.currentActivity ?: return@Coroutine mapOf("error" to "failed")
      // The option for a "Sign in with Google" button the person tapped: Google's account sheet,
      // which can add an account, and which Google never pauses after the person closes it
      val option = GetSignInWithGoogleOption.Builder(serverClientId).build()
      val request = GetCredentialRequest.Builder().addCredentialOption(option).build()

      try {
        val credential = CredentialManager.create(activity).getCredential(activity, request).credential
        if (credential is CustomCredential &&
          GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL == credential.type
        ) {
          mapOf("idToken" to GoogleIdTokenCredential.createFrom(credential.data).idToken)
        } else {
          mapOf("error" to "failed")
        }
      } catch (e: GetCredentialCancellationException) {
        mapOf("error" to "cancelled")
      } catch (e: NoCredentialException) {
        // No Google account on the phone: the browser sign-in can still add one
        mapOf("error" to "unavailable")
      } catch (e: GetCredentialProviderConfigurationException) {
        mapOf("error" to "unavailable")
      } catch (e: GetCredentialUnsupportedException) {
        mapOf("error" to "unavailable")
      } catch (e: GetCredentialException) {
        mapOf("error" to "failed")
      }
    }
  }
}
