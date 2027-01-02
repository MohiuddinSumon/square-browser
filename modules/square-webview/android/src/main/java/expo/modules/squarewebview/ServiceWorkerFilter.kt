// Copyright (c) 2025 SquareBrowser Contributors
package expo.modules.squarewebview

import android.content.Context
import android.net.Uri
import android.util.Log
import android.webkit.ServiceWorkerClient
import android.webkit.ServiceWorkerController
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import expo.modules.squareadblock.AdBlockEngine
import java.io.ByteArrayInputStream

/**
 * The ad and adult filters for service workers. Their requests never reach a WebViewClient, so
 * without this a site with a worker loads anything it likes. Android has one worker client for
 * the whole app, so it covers both engines and must stay the only one.
 *
 * A worker belongs to no tab, so "Block Adult Sites" is kept here as one app-wide copy, pushed
 * from JS by [update]. Ad Blocker is already app-wide, in [AdBlockEngine].
 */
object ServiceWorkerFilter {
  private class Adult(val block: Boolean, val allowed: Set<String>)

  @Volatile private var adult = Adult(false, emptySet())

  fun update(blockAdult: Boolean, allowed: List<String>) {
    adult = Adult(blockAdult, allowed.map { it.lowercase() }.toSet())
  }

  /** Call on the main thread, before the first page loads. */
  fun install(context: Context) {
    val app = context.applicationContext
    try {
      ServiceWorkerController.getInstance().setServiceWorkerClient(object : ServiceWorkerClient() {
        // Runs on a WebView background thread.
        override fun shouldInterceptRequest(request: WebResourceRequest): WebResourceResponse? {
          val now = adult
          val blocked = WorkerRules.isBlocked(
            host = request.url?.host,
            workerHost = workerHost(request.requestHeaders),
            isNavigation = isNavigation(request),
            allowed = now.allowed,
            isAd = AdBlockEngine::shouldBlock,
            isAdult = { now.block && AdultList.matches(app, it, now.allowed) },
          )
          if (!blocked) return null
          return WebResourceResponse("text/plain", "utf-8", 204, "No Content", emptyMap(), ByteArrayInputStream(ByteArray(0)))
        }
      })
    } catch (e: Exception) {
      // No usable WebView provider: there are no pages to filter either.
      Log.w("SquareWebView", "Service worker filter not installed", e)
    }
  }

  private fun header(headers: Map<String, String>?, name: String): String? =
    headers?.entries?.firstOrNull { it.key.equals(name, ignoreCase = true) }?.value

  /** The site the worker belongs to, as far as the request says. */
  private fun workerHost(headers: Map<String, String>?): String? =
    (header(headers, "Origin") ?: header(headers, "Referer"))?.let { Uri.parse(it).host }

  /**
   * A worker fetching a page arrives with isForMainFrame false, so go by the headers. A script
   * can set Accept by itself, but not add Upgrade-Insecure-Requests without the other server
   * agreeing to it (CORS).
   */
  private fun isNavigation(request: WebResourceRequest): Boolean =
    request.isForMainFrame ||
      (header(request.requestHeaders, "Upgrade-Insecure-Requests") != null &&
        header(request.requestHeaders, "Accept")?.startsWith("text/html") == true)
}
