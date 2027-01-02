// Copyright (c) 2025 SquareBrowser Contributors
package expo.modules.squarewebview

import android.app.Activity
import android.content.Context
import android.content.Intent
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

/**
 * Keeps the activity's intent the latest one. Android recreates a killed activity with its
 * first intent and delivers the icon that was just tapped to onNewIntent, before JavaScript
 * runs; without this the tap is lost, or an older site link opens again.
 */
class SquareWebViewPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context): List<ReactActivityLifecycleListener> =
    listOf(object : ReactActivityLifecycleListener {
      override fun onNewIntent(intent: Intent?): Boolean {
        if (intent != null) (activityContext as? Activity)?.intent = intent
        return false
      }
    })
}
