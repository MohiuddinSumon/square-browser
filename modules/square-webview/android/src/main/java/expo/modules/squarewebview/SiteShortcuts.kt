// Copyright (c) 2025 SquareBrowser Contributors
package expo.modules.squarewebview

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.net.Uri
import android.os.Build
import android.webkit.CookieManager
import androidx.core.content.ContextCompat
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * "Install as app": pins a site to the home screen. The icon opens SquareBrowser itself with a
 * launch link (see utils/siteApp.js), so the site stays under the same limits as any tab.
 * The manifest and icon are downloaded only when the user asks to install.
 */
object SiteShortcuts {
  private const val PINNED = "expo.modules.squarewebview.SHORTCUT_PINNED"
  private const val EXTRA_ID = "id"
  private const val TEXT_LIMIT = 512 * 1024
  private const val ICON_LIMIT = 2 * 1024 * 1024
  private const val TIMEOUT_MS = 10_000
  private const val ICON_PX = 432

  /** Told the id of a shortcut the launcher accepted. Android reports nothing on a refusal. */
  var onPinned: ((String) -> Unit)? = null
  private var receiverRegistered = false

  class Download(val bytes: ByteArray, val url: String)

  fun canPin(context: Context) =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && ShortcutManagerCompat.isRequestPinShortcutSupported(context)

  fun isPinned(context: Context, id: String) =
    ShortcutManagerCompat.getShortcuts(context, ShortcutManagerCompat.FLAG_MATCH_PINNED).any { it.id == id }

  /** https only, redirects included, with the WebView's cookies. Null on any failure. Blocks. */
  fun download(address: String, userAgent: String?, limit: Int = TEXT_LIMIT): Download? {
    var current = address
    val deadline = System.currentTimeMillis() + TIMEOUT_MS
    try {
      repeat(5) {
        val url = URL(current)
        if (url.protocol != "https") return null
        val connection = url.openConnection() as HttpURLConnection
        try {
          connection.instanceFollowRedirects = false
          connection.connectTimeout = TIMEOUT_MS
          connection.readTimeout = TIMEOUT_MS
          if (!userAgent.isNullOrEmpty()) connection.setRequestProperty("User-Agent", userAgent)
          CookieManager.getInstance().getCookie(current)?.let { connection.setRequestProperty("Cookie", it) }
          val code = connection.responseCode
          if (code in 300..399) {
            current = URL(url, connection.getHeaderField("Location") ?: return null).toString()
            return@repeat
          }
          if (code != 200) return null
          val out = ByteArrayOutputStream()
          connection.inputStream.use { input ->
            val buffer = ByteArray(16 * 1024)
            while (true) {
              val read = input.read(buffer)
              if (read < 0) break
              out.write(buffer, 0, read)
              if (out.size() > limit || System.currentTimeMillis() > deadline) return null
            }
          }
          return Download(out.toByteArray(), current)
        } finally {
          connection.disconnect()
        }
      }
    } catch (e: Exception) {
      return null
    }
    return null
  }

  /** Asks the launcher to pin the site. Blocks while the icon downloads. */
  fun pin(
    context: Context,
    id: String,
    label: String,
    iconUrl: String?,
    maskable: Boolean,
    letter: String,
    color: String,
    link: String,
    userAgent: String?,
  ): Boolean {
    if (!canPin(context)) return false
    return try {
      val activity = context.packageManager.getLaunchIntentForPackage(context.packageName)?.component ?: return false
      // Aimed at our own activity, so no other app can receive it.
      val open = Intent(Intent.ACTION_VIEW, Uri.parse(link)).setComponent(activity)
      val picture = iconUrl?.let { download(it, userAgent, ICON_LIMIT) }?.let { decode(it.bytes) }
      val icon = when {
        picture == null -> IconCompat.createWithBitmap(letterTile(letter, color))
        maskable -> IconCompat.createWithAdaptiveBitmap(padForAdaptive(picture))
        else -> IconCompat.createWithBitmap(picture)
      }
      val shortcut = ShortcutInfoCompat.Builder(context, id)
        .setShortLabel(label)
        .setIcon(icon)
        .setIntent(open)
        .build()
      // Android keeps the old name and icon of a shortcut that is already there.
      ShortcutManagerCompat.updateShortcuts(context, listOf(shortcut))
      listen(context)
      val accepted = PendingIntent.getBroadcast(
        context,
        id.hashCode(),
        Intent(PINNED).setPackage(context.packageName).putExtra(EXTRA_ID, id),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
      )
      ShortcutManagerCompat.requestPinShortcut(context, shortcut, accepted.intentSender)
    } catch (e: Exception) {
      false
    }
  }

  @Synchronized
  private fun listen(context: Context) {
    if (receiverRegistered) return
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(c: Context, intent: Intent) {
        intent.getStringExtra(EXTRA_ID)?.let { onPinned?.invoke(it) }
      }
    }
    ContextCompat.registerReceiver(
      context.applicationContext, receiver, IntentFilter(PINNED), ContextCompat.RECEIVER_NOT_EXPORTED,
    )
    receiverRegistered = true
  }

  /** Decodes at about icon size, so a huge picture can't use up memory. */
  private fun decode(bytes: ByteArray): Bitmap? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    val largest = maxOf(bounds.outWidth, bounds.outHeight)
    if (largest <= 0) return null
    val options = BitmapFactory.Options().apply {
      inSampleSize = 1
      while (largest / inSampleSize > ICON_PX * 2) inSampleSize *= 2
    }
    return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
  }

  /**
   * A web "maskable" icon keeps its content in the middle 80%; an Android adaptive icon only
   * shows the middle 67%. Without a margin of the icon's own background, launchers cut the logo.
   */
  private fun padForAdaptive(icon: Bitmap): Bitmap {
    val side = maxOf(icon.width, icon.height) * 6 / 5
    val bitmap = Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    canvas.drawColor(icon.getPixel(0, 0))
    canvas.drawBitmap(icon, (side - icon.width) / 2f, (side - icon.height) / 2f, null)
    return bitmap
  }

  /** The same letter tile the app shows for sites (components/SiteIcon.js). */
  private fun letterTile(letter: String, color: String): Bitmap {
    val bitmap = Bitmap.createBitmap(ICON_PX, ICON_PX, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    paint.color = try { Color.parseColor(color) } catch (e: IllegalArgumentException) { Color.DKGRAY }
    val corner = ICON_PX * 0.26f
    canvas.drawRoundRect(0f, 0f, ICON_PX.toFloat(), ICON_PX.toFloat(), corner, corner, paint)
    paint.color = Color.WHITE
    paint.textAlign = Paint.Align.CENTER
    paint.textSize = ICON_PX * 0.46f
    paint.isFakeBoldText = true
    canvas.drawText(letter, ICON_PX / 2f, ICON_PX / 2f - (paint.ascent() + paint.descent()) / 2f, paint)
    return bitmap
  }
}
