// Copyright (c) 2025 SquareBrowser Contributors
package expo.modules.squarewebview

import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * SquareBrowser's own WebView component for Android (phase 1 of replacing
 * react-native-webview there). See modules/square-webview/index.js for the JS side.
 */
class SquareWebViewModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SquareWebView")

    OnCreate {
      // Before any page can take a new one.
      appContext.reactContext?.let { FileChooser.deleteCaptures(it) }
      // Posted before any view is created, so it is in place for the first page.
      appContext.reactContext?.let { Handler(Looper.getMainLooper()).post { ServiceWorkerFilter.install(it) } }
    }

    // "Block Adult Sites" for service workers, which belong to no view.
    Function("setWorkerFilter") { blockAdult: Boolean, allowed: List<String> ->
      ServiceWorkerFilter.update(blockAdult, allowed)
    }

    // The file picker or camera for <input type="file"> reports back here.
    OnActivityResult { _, payload ->
      FileChooser.onResult(payload.requestCode, payload.resultCode, payload.data)
    }

    // Is the host on the bundled adult list, and not one the user allowed?
    Function("isAdultHost") { host: String, allowed: List<String> ->
      appContext.reactContext?.let { AdultList.matches(it, host, allowed.toSet()) } ?: false
    }

    // A website asks for the camera, microphone or location: { id, origin, kinds }.
    Events("onSitePermission")
    OnStartObserving("onSitePermission") {
      SitePermissions.ask = { request -> sendEvent("onSitePermission", request) }
    }
    OnStopObserving("onSitePermission") { SitePermissions.ask = null }
    OnDestroy {
      SitePermissions.ask = null
      Handler(Looper.getMainLooper()).post { SitePermissions.refuseAll() }
    }
    AsyncFunction("answerSitePermission") { id: Int, allow: Boolean ->
      SitePermissions.respond(id, allow)
    }.runOnQueue(Queues.MAIN)

    View(SquareWebView::class) {
      Events(
        "onLoadStart",
        "onLoadProgress",
        "onLoadEnd",
        "onNavigationStateChange",
        "onMessage",
        "onExternalUrl",
        "onOpenWindow",
        "onFileDownload",
        "onBlockedUrl"
      )

      Prop("sourceUri") { view: SquareWebView, uri: String? -> view.sourceUri = uri }
      Prop("userAgent") { view: SquareWebView, ua: String? -> view.userAgent = ua }
      Prop("documentStartScript") { view: SquareWebView, script: String? ->
        view.documentStartScript = script ?: ""
      }
      Prop("documentEndScript") { view: SquareWebView, script: String? ->
        view.documentEndScript = script ?: ""
      }
      Prop("pullToRefreshEnabled") { view: SquareWebView, enabled: Boolean? ->
        view.pullToRefreshEnabled = enabled ?: true
      }
      Prop("blockedHosts") { view: SquareWebView, hosts: List<String>? ->
        view.blockedHosts = hosts.orEmpty().map { it.lowercase() }.toSet()
      }
      Prop("userBlockedHosts") { view: SquareWebView, hosts: List<String>? ->
        view.userBlockedHosts = hosts.orEmpty().map { it.lowercase() }.toSet()
      }
      Prop("blockAdult") { view: SquareWebView, on: Boolean? -> view.blockAdult = on ?: false }
      Prop("allowedHosts") { view: SquareWebView, hosts: List<String>? ->
        view.allowedHosts = hosts.orEmpty().map { it.lowercase() }.toSet()
      }
      Prop("textZoom") { view: SquareWebView, percent: Int? -> view.textZoom = percent ?: 100 }
      Prop("active") { view: SquareWebView, active: Boolean? -> view.active = active ?: true }

      // Runs once per prop update, after every changed prop is set, so the user agent and
      // scripts are in place before the first page load.
      OnViewDidUpdateProps { view: SquareWebView -> view.applyProps() }
      OnViewDestroys { view: SquareWebView -> view.destroy() }

      // Ref methods. Same names as react-native-webview's, so BrowserTab, BrowserContext and
      // the navigation controls work with either engine.
      AsyncFunction("reload") { view: SquareWebView -> view.reload() }.runOnQueue(Queues.MAIN)
      AsyncFunction("goBack") { view: SquareWebView -> view.goBack() }.runOnQueue(Queues.MAIN)
      AsyncFunction("goForward") { view: SquareWebView -> view.goForward() }.runOnQueue(Queues.MAIN)
      AsyncFunction("stopLoading") { view: SquareWebView -> view.stopLoading() }.runOnQueue(Queues.MAIN)
      AsyncFunction("injectJavaScript") { view: SquareWebView, script: String ->
        view.injectJavaScript(script)
      }.runOnQueue(Queues.MAIN)
      AsyncFunction("loadUrl") { view: SquareWebView, url: String -> view.loadUrl(url) }.runOnQueue(Queues.MAIN)
    }
  }
}
