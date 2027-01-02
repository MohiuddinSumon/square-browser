// Copyright (c) 2025 SquareBrowser Contributors
package expo.modules.squarewebview

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class WorkerRulesTest {
  private fun blocked(
    host: String?,
    workerHost: String? = "news.example",
    isNavigation: Boolean = false,
    allowed: Set<String> = emptySet(),
  ) = WorkerRules.isBlocked(
    host, workerHost, isNavigation, allowed,
    isAd = { it == "ads.example" },
    isAdult = { it == "adult.example" },
  )

  @Test fun blocksListedHosts() {
    assertTrue(blocked("ads.example"))
    assertTrue(blocked("adult.example"))
    assertFalse(blocked("cdn.example"))
    assertFalse(blocked(null))
  }

  @Test fun adListLeavesPagesAlone() {
    assertFalse(blocked("ads.example", isNavigation = true))
    assertTrue(blocked("adult.example", isNavigation = true))
  }

  @Test fun allowedSiteKeepsItsImageServers() {
    val allowed = setOf("friend.example")
    assertFalse(blocked("adult.example", workerHost = "www.friend.example", allowed = allowed))
    assertTrue(blocked("ads.example", workerHost = "friend.example", allowed = allowed))
    assertTrue(blocked("adult.example", workerHost = null, allowed = allowed))
  }
}
