// Copyright (c) 2025 SquareBrowser Contributors
package expo.modules.squarewebview

/** What a service worker may not fetch. Pure: unit-tested in WorkerRulesTest. */
object WorkerRules {
  /**
   * [isNavigation]: the worker is fetching a page to show. As with pages, the ad list never
   * blocks those. [workerHost] (null if unknown) on the [allowed] list skips the adult list,
   * so a site the user allowed can use its image servers.
   */
  fun isBlocked(
    host: String?,
    workerHost: String?,
    isNavigation: Boolean,
    allowed: Set<String>,
    isAd: (String) -> Boolean,
    isAdult: (String) -> Boolean,
  ): Boolean {
    if (host.isNullOrEmpty()) return false
    if (!isNavigation && isAd(host)) return true
    return !LinkRules.isBlockedHost(workerHost, allowed) && isAdult(host)
  }
}
