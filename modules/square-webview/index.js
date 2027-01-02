/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * SquareBrowser's own Android WebView component (phase 1 of replacing react-native-webview
 * on Android). It takes the subset of react-native-webview props BrowserTab uses and fires
 * events with the same shapes, so BrowserTab can switch engines with one flag:
 *
 *   source={{ uri }}, userAgent,
 *   injectedJavaScriptBeforeContentLoaded  -> runs at document start (main frame)
 *   injectedJavaScript                     -> runs when the page finishes loading (main frame)
 *   onLoadStart / onLoadProgress / onLoadEnd / onNavigationStateChange / onMessage
 *   onExternalUrl({ nativeEvent: { url, web } }) for app links: whatsapp:, intent:, market: ...
 *     and (web: true) Play Store / WhatsApp web links. The page is NOT loaded; call
 *     ref.loadUrl(url) to load it anyway ("Stay in browser").
 *   onOpenWindow({ nativeEvent: { targetUrl, userGesture } }) for window.open / target="_blank"
 *   blockedHosts: domains whose pages a tapped link may not open (suffix match)
 *   userBlockedHosts: the user's block list; a link there is refused and reported through
 *     onBlockedUrl({ nativeEvent: { url } })
 *   blockAdult / allowedHosts: also refuse the bundled adult list (links and embedded content),
 *     except for allowedHosts
 *   textZoom: web page text size in percent
 *   active: false while the tab is hidden. If the page's renderer dies then (Android frees
 *     memory), the page reloads only once the tab is active again
 *   pullToRefreshEnabled: Android's own pull to refresh (default on)
 *   onFileDownload({ nativeEvent: { url, fileName, started, pageUrl, canGoBack, canGoForward } }):
 *     a download was handed to Android's download manager (started) or couldn't be (blob:/data:
 *     links, errors). pageUrl is the last page that really loaded ('' if none).
 *
 * Ref methods: reload, goBack, goForward, stopLoading, injectJavaScript(js), loadUrl(url).
 * Other react-native-webview props are ignored; the native side applies the settings
 * BrowserTab used to pass (see BrowserWebView.kt).
 */
import React, { forwardRef } from 'react';
import { Platform } from 'react-native';
import { requireOptionalNativeModule, requireNativeView } from 'expo';

const nativeModule = Platform.OS === 'android' ? requireOptionalNativeModule('SquareWebView') : null;
const NativeView = nativeModule ? requireNativeView('SquareWebView') : null;

/** True when this build includes the native engine (Android dev/release builds after prebuild). */
export const isNativeWebViewAvailable = NativeView != null;

/** True when the bundled adult list has this host (always false without the native module). */
export const isAdultHost = (host, allowed = []) => 
  // Also false in a dev build made before the list existed.
  (nativeModule?.isAdultHost ? nativeModule.isAdultHost(host, allowed) : false);

/**
 * "Block Adult Sites" for what service workers fetch, with either engine: they belong to no
 * view, so the blockAdult / allowedHosts props don't reach them.
 */
export const setWorkerFilter = (blockAdult, allowed = []) =>
  nativeModule?.setWorkerFilter?.(!!blockAdult, allowed);

/**
 * Calls handler({ id, origin, kinds: ['camera' | 'microphone' | 'location'] }) when a website asks
 * for one of them, with either engine. Each must be answered with answerSitePermission(id, allow).
 * Without a listener every site is refused. Returns the unsubscribe function.
 */
export const addSitePermissionListener = (handler) => {
  if (!nativeModule?.answerSitePermission) return () => {}; // older dev build
  const subscription = nativeModule.addListener('onSitePermission', handler);
  return () => subscription.remove();
};
export const answerSitePermission = (id, allow) => nativeModule.answerSitePermission(id, allow);

/* "Install as app" (SiteShortcuts.kt). All of these do nothing on iOS, web and older builds. */
export const canPinShortcut = () => (nativeModule?.canPinShortcut ? nativeModule.canPinShortcut() : false);
export const isShortcutPinned = (id) => (nativeModule?.isShortcutPinned ? nativeModule.isShortcutPinned(id) : false);
/** https only, at most 512 KB. Resolves { text, url (after redirects) } or null. */
export const fetchSiteText = async (url, userAgent) =>
  (nativeModule?.fetchSiteText ? nativeModule.fetchSiteText(url, userAgent ?? null) : null);
/** Resolves true when the launcher took the request (the user still has to confirm it). */
export const pinShortcut = async (options) =>
  (nativeModule?.pinShortcut ? nativeModule.pinShortcut(options) : false);
export const setAppOrientation = (orientation) => {
  nativeModule?.setAppOrientation?.(orientation ?? null)?.catch?.(() => {});
};
export const moveToBackground = () => {
  nativeModule?.moveToBackground?.()?.catch?.(() => {});
};
const listen = (event, supported, handler) => {
  if (!supported) return () => {};
  const subscription = nativeModule.addListener(event, handler);
  return () => subscription.remove();
};
export const addShortcutPinnedListener = (handler) =>
  listen('onShortcutPinned', !!nativeModule?.pinShortcut, handler);
export const addLauncherOpenListener = (handler) =>
  listen('onLauncherOpen', !!nativeModule?.pinShortcut, () => handler());

const NO_HOSTS = [];

export const SquareWebView = forwardRef(function SquareWebView(
  {
    source,
    userAgent,
    injectedJavaScriptBeforeContentLoaded,
    injectedJavaScript,
    style,
    onLoadStart,
    onLoadProgress,
    onLoadEnd,
    onNavigationStateChange,
    onMessage,
    onExternalUrl,
    onOpenWindow,
    onFileDownload,
    pullToRefreshEnabled = true,
    blockedHosts,
    userBlockedHosts,
    onBlockedUrl,
    blockAdult = false,
    allowedHosts,
    textZoom = 100,
    active = true,
  },
  ref
) {
  if (!NativeView) return null;
  return (
    <NativeView
      ref={ref}
      style={style}
      sourceUri={source?.uri ?? null}
      userAgent={userAgent ?? null}
      documentStartScript={injectedJavaScriptBeforeContentLoaded || ''}
      documentEndScript={injectedJavaScript || ''}
      onLoadStart={onLoadStart}
      onLoadProgress={onLoadProgress}
      onLoadEnd={onLoadEnd}
      // react-native-webview passes the bare state object here, not a { nativeEvent } event.
      onNavigationStateChange={onNavigationStateChange && ((e) => onNavigationStateChange(e.nativeEvent))}
      onMessage={onMessage}
      onExternalUrl={onExternalUrl}
      onOpenWindow={onOpenWindow}
      onFileDownload={onFileDownload}
      pullToRefreshEnabled={pullToRefreshEnabled}
      blockedHosts={blockedHosts || NO_HOSTS}
      userBlockedHosts={userBlockedHosts || NO_HOSTS}
      onBlockedUrl={onBlockedUrl}
      blockAdult={blockAdult}
      allowedHosts={allowedHosts || NO_HOSTS}
      textZoom={textZoom}
      active={active}
    />
  );
});
