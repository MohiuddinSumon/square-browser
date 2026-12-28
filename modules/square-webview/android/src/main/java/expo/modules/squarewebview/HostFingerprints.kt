// Copyright (c) 2025 SquareBrowser Contributors
package expo.modules.squarewebview

/**
 * Reads the compact host list built by scripts/build-adultlist.js (see there for the layout).
 * Pure Kotlin, unit-tested in HostFingerprintsTest. [data] is never changed, so lookups are safe
 * from WebView's IO threads.
 */
class HostFingerprints(private val data: ByteArray) {
  init {
    require(data.size >= ENTRIES && String(data, 0, 4, Charsets.ISO_8859_1) == "SQA1") { "not a host list" }
    require(data.size == ENTRIES + int(4) * 3) { "host list is cut short" }
  }

  /** True when [host] or a parent domain is listed and [host] isn't inside [allowed]. */
  fun matches(host: String?, allowed: Set<String> = emptySet()): Boolean {
    if (host.isNullOrEmpty() || LinkRules.isBlockedHost(host, allowed)) return false
    var h = host.lowercase().trimEnd('.')
    while (h.contains('.')) {
      if (contains(fingerprint(h))) return true
      h = h.substring(h.indexOf('.') + 1)
    }
    return false
  }

  private fun contains(print: Long): Boolean {
    val bucket = (print shr 24).toInt()
    val wanted = (print and 0xFFFFFF).toInt()
    // About 14 entries per bucket: a plain scan is as fast as a search.
    for (i in int(8 + bucket * 4) until int(12 + bucket * 4)) {
      val at = ENTRIES + i * 3
      if ((byte(at) shl 16 or (byte(at + 1) shl 8) or byte(at + 2)) == wanted) return true
    }
    return false
  }

  private fun byte(at: Int) = data[at].toInt() and 0xFF
  private fun int(at: Int) = byte(at) shl 24 or (byte(at + 1) shl 16) or (byte(at + 2) shl 8) or byte(at + 3)

  companion object {
    private const val ENTRIES = 8 + 65537 * 4

    /** 40-bit fingerprint; must equal scripts/adultlist/hash.js. */
    fun fingerprint(host: String): Long {
      var h = -3750763034362895579L // FNV-1a 64 offset basis
      for (c in host) h = (h xor c.code.toLong()) * 0x100000001b3L
      h = h xor (h ushr 33)
      h *= -49064778989728563L // 0xff51afd7ed558ccd
      h = h xor (h ushr 33)
      h *= -4265267296055464877L // 0xc4ceb9fe1a85ec53
      h = h xor (h ushr 33)
      return h ushr 24
    }
  }
}
