// Copyright (c) 2025 SquareBrowser Contributors
package expo.modules.squarewebview

import android.content.Context
import android.util.Log

/**
 * The bundled adult-site list (assets/adultlist.bin). Read on first use, so it takes no memory
 * (about 3 MB) unless "Block Adult Sites" is on. The first lookup waits for the read: letting
 * pages through while it loads would leave a gap at every start.
 */
object AdultList {
  private var list: HostFingerprints? = null
  private var failed = false

  @Synchronized
  private fun get(context: Context): HostFingerprints? {
    if (list == null && !failed) {
      try {
        list = HostFingerprints(context.applicationContext.assets.open("adultlist.bin").use { it.readBytes() })
      } catch (e: Exception) {
        // The short list in utils/adultDomains.js still applies.
        failed = true
        Log.w("SquareWebView", "Adult list not loaded", e)
      }
    }
    return list
  }

  fun matches(context: Context, host: String?, allowed: Set<String>): Boolean =
    get(context)?.matches(host, allowed) ?: false
}
