package expo.modules.driveaccess

import android.app.Activity
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.ClearTokenRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.Scope
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** The files this app creates in the Drive of the person, and no other file of theirs. */
private const val SCOPE = "https://www.googleapis.com/auth/drive.file"
private const val CONSENT = 7431

/**
 * Asks Google Play services for a token to the Drive of the person. Google knows the app by its
 * package and its signature, so there is no key in the app, and it keeps the consent itself: once
 * given, tokens come with nothing on the screen.
 */
class DriveAccessModule : Module() {
  private var waiting: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("DriveAccess")

    // A token, or null when Google has to ask the person first and `ask` is false, or when they said no.
    AsyncFunction("token") { ask: Boolean, promise: Promise ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val request = AuthorizationRequest.builder().setRequestedScopes(listOf(Scope(SCOPE))).build()
      Identity.getAuthorizationClient(context).authorize(request)
        .addOnSuccessListener { result ->
          when {
            !result.hasResolution() -> settle(promise, result)
            !ask -> promise.resolve(null)
            else -> consent(result, promise)
          }
        }
        .addOnFailureListener { fail(promise, it) }
    }

    // Play services hands out the same token until it expires; one that Drive refused has to be forgotten.
    AsyncFunction("forget") { token: String, promise: Promise ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      Identity.getAuthorizationClient(context).clearToken(ClearTokenRequest.builder().setToken(token).build())
        .addOnCompleteListener { promise.resolve(null) }
    }

    OnActivityResult { _, (requestCode, resultCode, data) ->
      if (requestCode != CONSENT) return@OnActivityResult
      val promise = waiting ?: return@OnActivityResult
      waiting = null
      val context = appContext.reactContext
      if (context == null || (resultCode != Activity.RESULT_OK && data == null)) {
        promise.resolve(null)
        return@OnActivityResult
      }
      try {
        settle(promise, Identity.getAuthorizationClient(context).getAuthorizationResultFromIntent(data))
      } catch (e: ApiException) {
        // Closing the screen of Google is an answer, not a failure.
        if (resultCode != Activity.RESULT_OK && e.statusCode != 10) promise.resolve(null) else fail(promise, e)
      }
    }
  }

  private fun consent(result: AuthorizationResult, promise: Promise) {
    val activity = appContext.currentActivity
    val intent = result.pendingIntent
    if (activity == null || intent == null) {
      promise.resolve(null)
      return
    }
    waiting?.resolve(null)
    waiting = promise
    try {
      activity.startIntentSenderForResult(intent.intentSender, CONSENT, null, 0, 0, 0)
    } catch (e: Exception) {
      waiting = null
      fail(promise, e)
    }
  }

  /** The person may untick the access to Drive and go on: that is a no. */
  private fun settle(promise: Promise, result: AuthorizationResult) {
    promise.resolve(if (result.grantedScopes.contains(SCOPE)) result.accessToken else null)
  }

  private fun fail(promise: Promise, e: Exception) {
    val status = (e as? ApiException)?.statusCode
    promise.reject("ERR_DRIVE_ACCESS", "Google Play services: ${status ?: e.message}", e)
  }
}
