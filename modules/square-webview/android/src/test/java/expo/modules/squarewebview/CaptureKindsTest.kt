// Copyright (c) 2025 SquareBrowser Contributors
package expo.modules.squarewebview

import org.junit.Assert.assertEquals
import org.junit.Test

class CaptureKindsTest {
  private fun check(photo: Boolean, video: Boolean, vararg accept: String) =
    assertEquals(CaptureKinds(photo, video), CaptureKinds.of(arrayOf(*accept)))

  @Test fun photos() {
    check(true, false, "image/*")
    check(true, false, "image/jpeg", "application/pdf")
    check(true, false, ".pdf, .JPG")
  }

  @Test fun videos() {
    check(false, true, "video/*")
    check(true, true, "image/*,video/*")
  }

  @Test fun noCameraForOtherFiles() {
    check(false, false, "")
    check(false, false, "application/pdf", ".docx")
    check(false, false, "image/svg+xml")
    assertEquals(CaptureKinds(false, false), CaptureKinds.of(null))
  }
}
