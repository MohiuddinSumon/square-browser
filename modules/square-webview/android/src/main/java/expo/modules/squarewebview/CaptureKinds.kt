// Copyright (c) 2025 SquareBrowser Contributors
package expo.modules.squarewebview

/** What an `<input type="file">` lets the camera provide, from its `accept` list. */
data class CaptureKinds(val photo: Boolean, val video: Boolean) {
  val any get() = photo || video

  companion object {
    private val PHOTO = setOf(".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif")
    private val VIDEO = setOf(".mp4", ".mov", ".webm", ".3gp", ".mkv")

    /** Entries are MIME types or file extensions, and one string may hold several. */
    fun of(accept: Array<String>?): CaptureKinds {
      val types = accept.orEmpty().flatMap { it.split(",") }.map { it.trim().lowercase() }
      return CaptureKinds(
        photo = types.any { (it.startsWith("image/") && it != "image/svg+xml") || it in PHOTO },
        video = types.any { it.startsWith("video/") || it in VIDEO },
      )
    }
  }
}
