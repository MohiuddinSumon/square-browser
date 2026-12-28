// Copyright (c) 2025 SquareBrowser Contributors
package expo.modules.squarewebview

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HostFingerprintsTest {
  private val list = HostFingerprints(File("src/main/assets/adultlist.bin").readBytes())

  // Printed by scripts/adultlist/hash.js
  @Test fun sameFingerprintAsTheBuilder() {
    assertEquals(642396865049L, HostFingerprints.fingerprint("example.com"))
    assertEquals(88615746452L, HostFingerprints.fingerprint("pornhub.com"))
  }

  @Test fun matchesListedHostsAndSubdomains() {
    assertTrue(list.matches("pornhub.com"))
    assertTrue(list.matches("www.PornHub.com."))
    assertTrue(list.matches("explicit.bing.net"))
  }

  @Test fun leavesOrdinarySitesAlone() {
    for (h in listOf("google.com", "essex.ac.uk", "match.com", "nhs.uk", "localhost", "", null)) assertFalse(list.matches(h))
  }

  @Test fun allowedSitesPass() {
    assertFalse(list.matches("de.pornhub.com", setOf("pornhub.com")))
    assertTrue(list.matches("pornhub.com", setOf("de.pornhub.com")))
  }
}
