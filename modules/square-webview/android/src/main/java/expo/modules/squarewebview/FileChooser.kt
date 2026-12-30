// Copyright (c) 2025 SquareBrowser Contributors
package expo.modules.squarewebview

import android.Manifest
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.MediaStore
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import androidx.core.content.FileProvider
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.AppContext
import java.io.File
import java.util.UUID

/** Lets the camera app write into our cache, and nothing else. A subclass so it can't clash with
 *  another library's FileProvider in the merged manifest. */
class CaptureFileProvider : FileProvider()

/**
 * `<input type="file">`: opens Android's file picker, or the camera, and hands the files back to
 * the page. One at a time; the result arrives through SquareWebViewModule's OnActivityResult.
 *
 *  - `accept` has photos or videos: the picker also offers the camera
 *  - `capture` is set ("Take a photo" buttons): the camera opens directly
 *
 * The user takes the picture in the phone's camera app, so the site never sees the camera itself
 * and needs no site permission. The app does need Android's camera permission: once an app
 * declares it, Android refuses to open the camera app without it. If refused, the picker is used.
 */
object FileChooser {
  const val REQUEST_CODE = 0x5B01

  private var pending: ValueCallback<Array<Uri>>? = null
  /** Files the camera app may have filled for the open request. */
  private var captures: List<Pair<File, Uri>> = emptyList()

  fun open(appContext: AppContext, callback: ValueCallback<Array<Uri>>, params: WebChromeClient.FileChooserParams?): Boolean {
    val activity = appContext.currentActivity
    if (activity == null) {
      callback.onReceiveValue(null)
      return true
    }
    finish(null) // a page may not leave the previous request hanging
    pending = callback

    val kinds = CaptureKinds.of(params?.acceptTypes)
    val permissions = appContext.permissions
    if (!kinds.any || permissions == null || !activity.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
      launch(activity, params, CaptureKinds(false, false))
      return true
    }
    permissions.askForPermissions({ result ->
      val granted = result[Manifest.permission.CAMERA]?.status == PermissionsStatus.GRANTED
      activity.runOnUiThread {
        // Another file input may have been tapped meanwhile; that one has its own request.
        if (pending === callback) launch(activity, params, if (granted) kinds else CaptureKinds(false, false))
      }
    }, Manifest.permission.CAMERA)
    return true
  }

  private fun launch(activity: Activity, params: WebChromeClient.FileChooserParams?, kinds: CaptureKinds) {
    val picker = try { params?.createIntent() } catch (e: Exception) { null }
      ?: Intent(Intent.ACTION_GET_CONTENT).setType("*/*")
    picker.addCategory(Intent.CATEGORY_OPENABLE)
    if (params?.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) {
      picker.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
    }

    val cameras = try { cameraIntents(activity, kinds) } catch (e: Exception) { emptyList() }
    // "Take a photo": straight to the camera. If both are possible, the user has to choose.
    if (params?.isCaptureEnabled == true && cameras.size == 1 && start(activity, cameras[0])) return

    val chooser = Intent.createChooser(picker, params?.title)
    if (cameras.isNotEmpty()) chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, cameras.toTypedArray())
    if (!start(activity, chooser)) finish(null)
  }

  private fun start(activity: Activity, intent: Intent): Boolean = try {
    activity.startActivityForResult(intent, REQUEST_CODE)
    true
  } catch (e: ActivityNotFoundException) {
    false
  } catch (e: SecurityException) {
    false
  }

  private fun cameraIntents(context: Context, kinds: CaptureKinds): List<Intent> {
    val intents = mutableListOf<Intent>()
    val files = mutableListOf<Pair<File, Uri>>()
    fun add(action: String, extension: String) {
      val file = File(folder(context).apply { mkdirs() }, "${UUID.randomUUID()}.$extension")
      val uri = FileProvider.getUriForFile(context, "${context.packageName}.squarewebview.captures", file)
      files += file to uri
      intents += Intent(action)
        .putExtra(MediaStore.EXTRA_OUTPUT, uri)
        .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
        .apply { clipData = ClipData.newRawUri("", uri) }
    }
    if (kinds.photo) add(MediaStore.ACTION_IMAGE_CAPTURE, "jpg")
    if (kinds.video) add(MediaStore.ACTION_VIDEO_CAPTURE, "mp4")
    captures = files
    return intents
  }

  fun onResult(requestCode: Int, resultCode: Int, data: Intent?) {
    if (requestCode != REQUEST_CODE || pending == null) return
    if (resultCode != Activity.RESULT_OK) {
      finish(null)
      return
    }
    // The camera app fills our file and often returns no data at all.
    val captured = captures.filter { it.first.length() > 0 }.map { it.second }
    val uris = captured.toMutableList()
    if (uris.isEmpty()) data?.clipData?.let { clip -> for (i in 0 until clip.itemCount) uris += clip.getItemAt(i).uri }
    if (uris.isEmpty()) data?.data?.let { uris += it }
    finish(if (uris.isEmpty()) null else uris.toTypedArray())
  }

  /** Answers the page. Unused capture files go; used ones stay while the page may upload them. */
  private fun finish(uris: Array<Uri>?) {
    captures.forEach { (file, uri) -> if (uris?.contains(uri) != true) file.delete() }
    captures = emptyList()
    val callback = pending
    pending = null
    callback?.onReceiveValue(uris)
  }

  private fun folder(context: Context) = File(context.cacheDir, "captures")

  /** At app start no page is open that could still need them, and they may be ID photos. */
  fun deleteCaptures(context: Context) {
    folder(context).deleteRecursively()
  }
}
