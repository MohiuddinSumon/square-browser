// Copyright (c) 2025 SquareBrowser Contributors
package expo.modules.squarewebview

import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.WebView

/**
 * Websites asking for the camera, microphone or location. The question goes to JS
 * (utils/sitePermissions.js), which asks the user and then Android, and answers with [respond].
 *
 * Both engines come through here: SquareWebView directly, react-native-webview by reflection from
 * our patch (on its own it hands the camera to every site once the app has the permission).
 *
 * Every request gets an answer; a page left waiting would look stuck. All calls are on the main
 * thread.
 */
object SitePermissions {
  /** Sends a request to JS; null while JS isn't listening, and then every request is refused. */
  @Volatile var ask: ((Map<String, Any>) -> Unit)? = null

  private class Pending(val request: PermissionRequest?, val answer: (Boolean) -> Unit)

  private val pending = HashMap<Int, Pending>()
  private var nextId = 1

  @JvmStatic
  fun onPermissionRequest(view: WebView, request: PermissionRequest) {
    val kinds = request.resources.map {
      when (it) {
        PermissionRequest.RESOURCE_VIDEO_CAPTURE -> "camera"
        PermissionRequest.RESOURCE_AUDIO_CAPTURE -> "microphone"
        else -> null // protected media (DRM), MIDI: not supported
      }
    }
    if (kinds.isEmpty() || kinds.contains(null)) {
      request.deny()
      return
    }
    start(view, request.origin.toString(), kinds.filterNotNull(), Pending(request) { allow ->
      if (allow) request.grant(request.resources) else request.deny()
    })
  }

  @JvmStatic
  fun onPermissionRequestCanceled(request: PermissionRequest) {
    pending.entries.removeAll { it.value.request == request }
  }

  @JvmStatic
  fun onGeolocationRequest(view: WebView, origin: String, callback: GeolocationPermissions.Callback) {
    // retain = false: WebView must not remember the answer on disk.
    start(view, origin, listOf("location"), Pending(null) { allow -> callback.invoke(origin, allow, false) })
  }

  private fun start(view: WebView, origin: String, kinds: List<String>, entry: Pending) {
    val send = ask
    // A tab that isn't on screen may not ask: the user couldn't tell which page it is.
    if (send == null || !view.isShown) {
      entry.answer(false)
      return
    }
    val id = nextId++
    pending[id] = entry
    send(mapOf("id" to id, "origin" to origin, "kinds" to kinds))
  }

  fun respond(id: Int, allow: Boolean) {
    val entry = pending.remove(id) ?: return
    // The page may have closed while the user was deciding.
    try { entry.answer(allow) } catch (e: RuntimeException) { }
  }

  /** JS went away (reload, app closing): nobody will answer these any more. */
  fun refuseAll() = pending.keys.toList().forEach { respond(it, false) }
}
