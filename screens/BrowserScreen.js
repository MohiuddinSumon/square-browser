/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * BrowserScreen - Main browser interface component
 * Handles tab management, WebView rendering, and navigation
 */
import React, { useRef, useEffect, useCallback, useState, useMemo } from 'react';
import { View, StyleSheet, Platform, KeyboardAvoidingView, SafeAreaView, StatusBar, Modal, Text, TouchableOpacity, FlatList, BackHandler, Animated, Keyboard, Share, Linking, PermissionsAndroid, Dimensions, Pressable, ToastAndroid } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useBrowser } from '../context/BrowserContext';
import { showDialog, DialogFrame, DialogButton } from '../components/AppDialog';
import AddressBar from '../components/AddressBar';
import SiteIcon from '../components/SiteIcon';
import HomeScreen from '../components/HomeScreen';
import {
  attachToWebView,
  setBlockedDomains,
  setNativeAdBlockEnabled,
} from '../modules/square-adblock';
import { updatePlayback, stopPlaybackService, addMediaActionListener, evaluateInWebView } from '../modules/square-playback';
import { BACKGROUND_PLAY_SCRIPT } from './backgroundPlayScript';
import { darkPagesScript } from './darkPagesScript';
import { DOWNLOAD_SCRIPT } from './downloadScript';
import { popupScript } from './popupScript';
import { isPopupAllowed } from '../utils/popups';
import { saveBase64ToDownloads, fileNameFor } from '../modules/square-downloads';
import { PULL_TO_REFRESH_SCRIPT, PULL_THRESHOLD, PULL_MAX } from './pullToRefreshScript';
import { SquareWebView, isNativeWebViewAvailable, addSitePermissionListener, answerSitePermission, setAppOrientation, moveToBackground } from '../modules/square-webview';
import { siteAppScript } from './siteAppScript';
import { mayInstallFromPage, needsAppReload } from '../utils/siteApp';
import { createSitePermissions } from '../utils/sitePermissions';
import { getTheme } from '../theme.js';
import { formatClock } from '../i18n';
import { checkAdultPage } from '../utils/adultText';
import { hostMatches } from '../utils/protection';
import AdultWarning from '../components/AdultWarning';
import { useProtectedChange } from '../components/ProtectionGate';
import { useSheet, SHEET_PRESS } from '../components/useSheet';
import { ADULT_CHECK_SCRIPT } from './adultCheckScript';
import { hostOf } from '../utils/url';

/**
 * Bot-detection bypass script injected BEFORE page content loads.
 *
 * Cloudflare and similar services check for these signals during early JS execution.
 * Using injectedJavaScriptBeforeContentLoaded ensures we override them before the
 * page's own scripts run — injectedJavaScript (after DOMContentLoaded) is too late.
 *
 * Overrides:
 *   - navigator.webdriver → false  (explicit bot flag set by WebView runtimes)
 *   - window.chrome          → realistic Chrome object with runtime, loadTimes, csi, app
 *   - navigator.plugins      → 5 standard plugin entries present in real Chrome
 *   - navigator.mimeTypes    → matching MIME types for the above plugins
 *
 * NOTE: iOS — injectedJavaScriptBeforeContentLoaded only reaches the main frame, not
 * iframes. Cloudflare Turnstile runs in an iframe, so this fix is partial on iOS.
 * Android gets the full fix because the WebView injects into all frames.
 */
const BOT_BYPASS_SCRIPT = `
(function() {
  try {
    // 1. Clear the webdriver flag
    if (!/Android|iPhone|iPad|Mobi/i.test(navigator.userAgent)) Object.defineProperty(navigator, 'webdriver', {
      get: () => false,
      configurable: false,
    });

    // 2. Inject a realistic window.chrome object
    if (!/Android|iPhone|iPad|Mobi/i.test(navigator.userAgent) && (!window.chrome || !window.chrome.runtime)) {
      const chrome = {
        app: {
          isInstalled: false,
          InstallState: { DISABLED: 'disabled', INSTALLED: 'installed', NOT_INSTALLED: 'not_installed' },
          RunningState: { CANNOT_RUN: 'cannot_run', READY_TO_RUN: 'ready_to_run', RUNNING: 'running' },
          getDetails: function() {},
          getIsInstalled: function() {},
          installState: function() {},
          runningState: function() {},
        },
        runtime: {
          OnInstalledReason: { CHROME_UPDATE: 'chrome_update', INSTALL: 'install', SHARED_MODULE_UPDATE: 'shared_module_update', UPDATE: 'update' },
          OnRestartRequiredReason: { APP_UPDATE: 'app_update', OS_UPDATE: 'os_update', PERIODIC: 'periodic' },
          PlatformArch: { ARM: 'arm', ARM64: 'arm64', MIPS: 'mips', MIPS64: 'mips64', X86_32: 'x86-32', X86_64: 'x86-64' },
          PlatformNaclArch: { ARM: 'arm', MIPS: 'mips', MIPS64: 'mips64', X86_32: 'x86-32', X86_64: 'x86-64' },
          PlatformOs: { ANDROID: 'android', CROS: 'cros', LINUX: 'linux', MAC: 'mac', OPENBSD: 'openbsd', WIN: 'win' },
          RequestUpdateCheckStatus: { NO_UPDATE: 'no_update', THROTTLED: 'throttled', UPDATE_AVAILABLE: 'update_available' },
          id: undefined,
        },
        loadTimes: function() {
          return {
            commitLoadTime: Date.now() / 1000,
            connectionInfo: 'h2',
            finishDocumentLoadTime: 0,
            finishLoadTime: 0,
            firstPaintAfterLoadTime: 0,
            firstPaintTime: 0,
            navigationType: 'Other',
            npnNegotiatedProtocol: 'h2',
            requestTime: Date.now() / 1000 - 0.1,
            startLoadTime: Date.now() / 1000 - 0.05,
            wasAlternateProtocolAvailable: false,
            wasFetchedViaSpdy: true,
            wasNpnNegotiated: true,
          };
        },
        csi: function() {
          return { onloadT: Date.now(), pageT: Date.now() - performance.timing.navigationStart, startE: performance.timing.navigationStart, tran: 15 };
        },
      };
      try { Object.defineProperty(window, 'chrome', { value: chrome, writable: false, enumerable: true, configurable: false }); }
      catch(e) { window.chrome = chrome; }
    }

    // 3. Spoof navigator.plugins with realistic Chrome entries.
    // Desktop only: real mobile Chrome has no plugins, so faking PDF viewers behind a
    // mobile user agent is itself a bot signal (OLX's firewall rejected logins over it).
    if (/Android|iPhone|iPad|Mobi/i.test(navigator.userAgent)) { return; }
    const pluginData = [
      { name: 'PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format', mimeTypes: [{ type: 'application/pdf', suffixes: 'pdf' }, { type: 'text/pdf', suffixes: 'pdf' }] },
      { name: 'Chrome PDF Viewer', filename: 'internal-pdf-viewer', description: '', mimeTypes: [{ type: 'application/pdf', suffixes: 'pdf' }, { type: 'text/pdf', suffixes: 'pdf' }] },
      { name: 'Chromium PDF Viewer', filename: 'internal-pdf-viewer', description: '', mimeTypes: [{ type: 'application/pdf', suffixes: 'pdf' }, { type: 'text/pdf', suffixes: 'pdf' }] },
      { name: 'Microsoft Edge PDF Viewer', filename: 'internal-pdf-viewer', description: '', mimeTypes: [{ type: 'application/pdf', suffixes: 'pdf' }, { type: 'text/pdf', suffixes: 'pdf' }] },
      { name: 'WebKit built-in PDF', filename: 'internal-pdf-viewer', description: '', mimeTypes: [{ type: 'application/pdf', suffixes: 'pdf' }, { type: 'text/pdf', suffixes: 'pdf' }] },
    ];

    function makeMimeType(type, suffixes, plugin) {
      return { type, suffixes, description: '', enabledPlugin: plugin };
    }

    function makePlugin(data) {
      const plugin = { name: data.name, filename: data.filename, description: data.description, length: data.mimeTypes.length };
      data.mimeTypes.forEach((mt, i) => { plugin[i] = makeMimeType(mt.type, mt.suffixes, plugin); });
      plugin.item = (i) => plugin[i];
      plugin.namedItem = (name) => Object.values(plugin).find(v => v && v.type === name) || null;
      plugin[Symbol.iterator] = function*() { for (let i = 0; i < this.length; i++) yield this[i]; };
      return plugin;
    }

    const plugins = pluginData.map(makePlugin);
    plugins.item = (i) => plugins[i] || null;
    plugins.namedItem = (name) => plugins.find(p => p.name === name) || null;
    plugins.refresh = () => {};
    plugins[Symbol.iterator] = function*() { for (let i = 0; i < this.length; i++) yield this[i]; };

    try { Object.defineProperty(navigator, 'plugins', { get: () => plugins, configurable: false }); } catch(e) {}

    // 4. Spoof mimeTypes to match plugins
    const allMime = plugins.flatMap((p, pi) => pluginData[pi].mimeTypes.map(mt => makeMimeType(mt.type, mt.suffixes, p)));
    const mimeTypes = {};
    allMime.forEach((mt, i) => { mimeTypes[i] = mt; mimeTypes[mt.type] = mt; });
    mimeTypes.length = allMime.length;
    mimeTypes.item = (i) => mimeTypes[i] || null;
    mimeTypes.namedItem = (name) => mimeTypes[name] || null;
    mimeTypes[Symbol.iterator] = function*() { for (let i = 0; i < this.length; i++) yield this[i]; };

    try { Object.defineProperty(navigator, 'mimeTypes', { get: () => mimeTypes, configurable: false }); } catch(e) {}

  } catch(err) {
    // Never surface errors to the page
  }
})();
true;
`;

/**
 * Ad-block domain list — used both in injected JS (network interception) and in
 * onShouldStartLoadWithRequest (native navigation guard).
 * Covers the most impactful ad-serving networks while avoiding false positives on
 * legitimate content domains.
 */
const AD_DOMAINS = [
  // Google ad infrastructure
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com',
  'googletagservices.com', 'pagead2.googlesyndication.com',
  // Programmatic / DSP / SSP
  'adnxs.com', 'rubiconproject.com', 'pubmatic.com', 'openx.net',
  'casalemedia.com', 'adsrvr.org', 'criteo.com', 'criteo.net',
  'sharethrough.com', 'triplelift.com', 'smartadserver.com',
  'adform.net', 'advertising.com', 'moatads.com', 'yieldmanager.com',
  '2mdn.net', 'aolcloud.net', 'adtech.de', 'media.net',
  // Native / content ads
  'outbrain.com', 'taboola.com',
  // Mobile ad networks
  'adcolony.com', 'applovin.com', 'mopub.com', 'chartboost.com',
  'vungle.com', 'ironsrc.com', 'admob.com',
  // Pop-under / click-hijack / native-ad networks common on streaming, forum and adult sites
  'popads.net', 'popcash.net', 'propellerads.com', 'adsterra.com',
  'exoclick.com', 'juicyads.com', 'hilltopads.net', 'onclickads.net',
  'adcash.com', 'clickadu.com',
  // ExoClick family (ad servers, native widgets, pop-under loaders, creative CDNs)
  'exosrv.com', 'exdynsrv.com', 'realsrv.com', 'magsrv.com', 'pemsrv.com',
  'bkcdn.net', 'bxcdn.net',
  // Other pop-under / push / native networks
  'juicyads.net', 'jads.co', 'trafficjunky.net', 'trafficjunky.com',
  'trafficstars.com', 'tsyndicate.com', 'trafficfactory.biz', 'traffichaus.com',
  'plugrush.com', 'adxpansion.com', 'clickaine.com', 'hilltopads.com',
  'highperformancegate.com', 'effectivegatecpm.com', 'profitablecpmrate.com',
  'propellerclick.com', 'onclkds.com', 'ad-maven.com', 'admaven.com', 'a-ads.com',
  'monetag.com', 'clickadilla.com', 'zeropark.com', 'evadav.com',
  'adspyglass.com', 'ero-advertising.com', 'tubecorporate.com', 'trafficforce.com',
  'adtng.com', 'smartyads.com', 'bidvertiser.com', 'revcontent.com',
  'mgid.com', 'adskeeper.com', 'richpush.co', 'popmyads.com',
  // Seen on movie-streaming sites: pop-under redirect targets, ad-exchange and tracker hosts
  'zeloru.com', 'acscdn.com', 'adexchangerapid.com', 'usrpubtrk.com',
  // Tracking / measurement (pure trackers, not login providers)
  'scorecardresearch.com', 'quantserve.com', 'chartbeat.com',
  'adsymptotic.com', 'amazon-adsystem.com',
];

// Share the domain list with the native request filter (no-op where unavailable).
setBlockedDomains(AD_DOMAINS);

// Schemes the WebView handles itself; everything else is an "open in app" link.
const INTERNAL_SCHEMES = ['http', 'https', 'about', 'data', 'blob', 'javascript', 'ws', 'wss'];
// Local-file schemes a web page must never navigate to.
const BLOCKED_NAV_SCHEMES = ['file', 'content'];

// Friendly names for the prompt; anything else shows its scheme or package name.
const APP_NAMES = {
  whatsapp: 'WhatsApp', 'com.whatsapp': 'WhatsApp', 'com.whatsapp.w4b': 'WhatsApp Business',
  market: 'Play Store', 'com.android.vending': 'Play Store',
  tg: 'Telegram', 'org.telegram.messenger': 'Telegram',
  fb: 'Facebook', 'com.facebook.katana': 'Facebook', 'fb-messenger': 'Messenger', 'com.facebook.orca': 'Messenger',
  instagram: 'Instagram', 'com.instagram.android': 'Instagram',
  viber: 'Viber', 'com.viber.voip': 'Viber',
  'com.google.android.youtube': 'YouTube', vnd_youtube: 'YouTube',
  'com.google.android.apps.maps': 'Google Maps', geo: 'Maps',
  'com.spotify.music': 'Spotify', spotify: 'Spotify',
};
const appName = (key) => APP_NAMES[key] || key;

const getScheme = (url = '') => (url.match(/^([a-z][a-z0-9+.-]*):/i) || [])[1]?.toLowerCase();

/** Web links that the matching app opens directly in other browsers (Android App Links). */
const getAppForWebLink = (u) => {
  const host = u.hostname.replace(/^www\./, '');
  if ((host === 'play.google.com' && u.pathname.startsWith('/store/apps')) || host === 'market.android.com') {
    const id = u.searchParams.get('id');
    if (id) return { label: 'Play Store', openUrl: `market://details?id=${encodeURIComponent(id)}` };
    return null;
  }
  // WhatsApp click-to-chat and group invites. whatsapp:// also opens WhatsApp Business.
  if (host === 'wa.me') {
    const phone = u.pathname.slice(1).split('/')[0];
    if (!/^\d+$/.test(phone)) return null; // wa.me/message/... short links have no app equivalent
    const text = u.searchParams.get('text');
    return {
      label: 'WhatsApp',
      openUrl: `whatsapp://send?phone=${phone}` + (text ? `&text=${encodeURIComponent(text)}` : ''),
      packageName: 'com.whatsapp',
    };
  }
  if (host === 'api.whatsapp.com' && u.pathname.startsWith('/send')) {
    return { label: 'WhatsApp', openUrl: `whatsapp://send${u.search}`, packageName: 'com.whatsapp' };
  }
  if (host === 'chat.whatsapp.com') {
    const code = u.pathname.slice(1).split('/')[0];
    if (!code) return null;
    return { label: 'WhatsApp', openUrl: `whatsapp://chat?code=${encodeURIComponent(code)}`, packageName: 'com.whatsapp' };
  }
  return null;
};

/**
 * Classifies a URL the WebView is about to load. Returns null for normal pages, or
 * { label, openUrl, packageName, stayUrl, fallbackUrl } for links that should open another app:
 *   - custom schemes (whatsapp:, tg:, upi:, mailto:, tel:, market:, ...)
 *   - Android intent:// links (converted to their real scheme)
 *   - Play Store and WhatsApp web links (converted to market:// / whatsapp://)
 * `stayUrl` is set when the page can also be loaded in the browser; `fallbackUrl` is the
 * page an intent:// link asks for when its app isn't installed.
 */
const getExternalAppLink = (url = '') => {
  if (Platform.OS !== 'android') return null;
  const scheme = getScheme(url);
  if (!scheme) return null;

  if (scheme === 'http' || scheme === 'https') {
    try {
      const app = getAppForWebLink(new URL(url));
      if (app) return { ...app, stayUrl: url };
    } catch (e) {}
    return null;
  }
  if (INTERNAL_SCHEMES.includes(scheme) || BLOCKED_NAV_SCHEMES.includes(scheme)) return null;

  if (scheme === 'intent') {
    // intent://host/path#Intent;scheme=xyz;package=com.app;S.browser_fallback_url=...;end
    const [base, extras = ''] = url.split('#Intent;');
    const get = (key) => (extras.match(new RegExp('(?:^|;)' + key + '=([^;]*)')) || [])[1];
    const realScheme = get('scheme');
    const packageName = get('package');
    let fallbackUrl = get('S.browser_fallback_url');
    try { fallbackUrl = fallbackUrl && decodeURIComponent(fallbackUrl); } catch (e) { fallbackUrl = null; }
    if (fallbackUrl && !/^https?:/i.test(fallbackUrl)) fallbackUrl = null;
    if (!realScheme) return packageName
      ? { label: appName(packageName), openUrl: `market://details?id=${packageName}`, packageName, fallbackUrl }
      : null;
    // intent://wa.me/123#Intent;scheme=https;... is just a web link: treat it like one.
    if (realScheme === 'http' || realScheme === 'https') {
      const webUrl = realScheme + ':' + base.slice('intent:'.length);
      return getExternalAppLink(webUrl) || { label: appName(packageName || 'app'), openUrl: webUrl, packageName, fallbackUrl: fallbackUrl || webUrl };
    }
    return {
      label: appName(packageName || realScheme),
      openUrl: realScheme + ':' + base.slice('intent:'.length),
      packageName,
      fallbackUrl,
    };
  }
  return { label: appName(scheme), openUrl: url };
};

const ANDROID_PERMISSIONS = {
  camera: ['android.permission.CAMERA'],
  microphone: ['android.permission.RECORD_AUDIO'],
  // Android lets the user give only the approximate location; that is enough for a site.
  location: ['android.permission.ACCESS_FINE_LOCATION', 'android.permission.ACCESS_COARSE_LOCATION'],
};

// Updated by BrowserScreen, so the prompts follow the chosen language.
let permissionText = (key) => key;

/** A website asks for the camera, microphone or location. See utils/sitePermissions.js. */
const sitePermissions = createSitePermissions({
  respond: answerSitePermission,

  ask: (origin, kinds) => new Promise((resolve) => {
    const t = permissionText;
    const site = hostOf(origin);
    const [title, icon] = kinds.includes('location') ? ['permissionLocation', 'location-outline']
      : kinds.length > 1 ? ['permissionCameraMicrophone', 'videocam-outline']
        : kinds[0] === 'camera' ? ['permissionCamera', 'camera-outline'] : ['permissionMicrophone', 'mic-outline'];
    showDialog(t(`browser.${title}`, { site }), t('browser.permissionMessage'), [
      { text: t('browser.permissionAllow'), onPress: () => resolve(true) },
      { text: t('browser.permissionDeny'), style: 'cancel', onPress: () => resolve(false) },
    ], { icon, onDismiss: () => resolve(false) });
  }),

  askSystem: async (kinds) => {
    const results = await PermissionsAndroid.requestMultiple(kinds.flatMap((kind) => ANDROID_PERMISSIONS[kind]));
    const has = (kind) => ANDROID_PERMISSIONS[kind].some((p) => results[p] === PermissionsAndroid.RESULTS.GRANTED);
    const missing = kinds.filter((kind) => !has(kind));
    // Android stops showing its own prompt after two refusals; only its settings can undo that.
    if (missing.some((kind) => ANDROID_PERMISSIONS[kind].some((p) => results[p] === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN))) {
      const t = permissionText;
      showDialog(t('browser.permissionOffTitle'), t('browser.permissionOffMessage'), [
        { text: t('browser.permissionOpenSettings'), onPress: () => Linking.openSettings() },
        { text: t('common.cancel'), style: 'cancel' },
      ], { icon: 'settings-outline', key: 'permissionOff' });
    }
    return missing.length === 0;
  },
});

let externalPromptVisible = false;

/**
 * Asks the user whether to open a link in another app (one prompt at a time).
 * If the app isn't installed: load the link's fallback page if it has one, otherwise
 * offer the app's Play Store page, otherwise say no app can open it.
 */
const promptOpenInApp = (t, { label, openUrl, packageName, fallbackUrl }, { onStayInBrowser, onFallback } = {}) => {
  if (externalPromptVisible) return;
  externalPromptVisible = true;
  const done = () => { externalPromptVisible = false; };
  const open = () => {
    Linking.openURL(openUrl).catch(() => {
      if (fallbackUrl && onFallback) {
        onFallback(fallbackUrl);
      } else if (packageName) {
        Linking.openURL(`market://details?id=${packageName}`).catch(() => {});
      } else {
        showDialog(t('browser.externalNoAppTitle'), t('browser.externalNoAppMessage'));
      }
    });
  };
  const buttons = [
    { text: t('common.cancel'), style: 'cancel', onPress: done },
    { text: t('browser.externalOpen', { label }), onPress: () => { done(); open(); } },
  ];
  if (onStayInBrowser) {
    buttons.splice(1, 0, { text: t('browser.externalStay'), onPress: () => { done(); onStayInBrowser(); } });
  }
  showDialog(t('browser.externalTitle'), t('browser.externalMessage', { label }), buttons, { icon: 'open-outline', onDismiss: done });
};

// Proves to the app that a popup request came from screens/popupScript.js in the main frame.
const POPUP_TOKEN = Math.random().toString(36).slice(2);
const POPUP_SCRIPT = popupScript(POPUP_TOKEN);

/** Returns true if the hostname belongs to a known ad/tracking domain */
const isAdHostname = (hostname = '') =>
  AD_DOMAINS.some(d => hostname === d || hostname.endsWith('.' + d));

/**
 * Injected BEFORE page content loads — intercepts network-layer ad requests.
 * Runs early so ad scripts cannot fire XHR/fetch before we override them.
 *
 * Blocks:
 *   - fetch() to ad domains → silent no-op
 *   - XMLHttpRequest to ad domains → silent no-op
 *   - document.createElement('script') for ad domains → inert element
 */
const AD_BLOCK_NETWORK_SCRIPT = `
(function() {
  try {
    var AD = ${JSON.stringify(AD_DOMAINS)};
    function _isAd(url) {
      try {
        var h = new URL(url, location.href).hostname;
        return AD.some(function(d) { return h === d || h.slice(-(d.length+1)) === '.'+d; });
      } catch(e) { return false; }
    }

    // 1. Block fetch() to ad domains
    var _fetch = window.fetch;
    window.fetch = function(resource, opts) {
      var url = typeof resource === 'string' ? resource : (resource && resource.url) || '';
      if (_isAd(url)) return new Promise(function() {});
      return _fetch.apply(this, arguments);
    };

    // 2. Block XHR to ad domains
    var _xhrOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function(method, url) {
      this._sqBlocked = _isAd(String(url));
      if (!this._sqBlocked) return _xhrOpen.apply(this, arguments);
    };
    var _xhrSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function() {
      if (!this._sqBlocked) return _xhrSend.apply(this, arguments);
    };

    // 3. Block dynamic <script> injection for ad domains
    var _createElement = document.createElement.bind(document);
    document.createElement = function(tag) {
      var el = _createElement(tag);
      if (typeof tag === 'string' && tag.toLowerCase() === 'script') {
        var _setSrc = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'src');
        if (_setSrc) {
          Object.defineProperty(el, 'src', {
            set: function(val) {
              if (_isAd(val)) { this._sqBlocked = true; return; }
              _setSrc.set.call(this, val);
            },
            get: function() { return _setSrc.get.call(this); },
            configurable: true,
          });
        }
      }
      return el;
    };

    // 4. Block location-based redirects to ad domains (used as window.open fallback)
    try {
      var _assign = Location.prototype.assign;
      Location.prototype.assign = function(url) {
        if (_isAd(url)) return;
        return _assign.call(this, url);
      };
      var _replace = Location.prototype.replace;
      Location.prototype.replace = function(url) {
        if (_isAd(url)) return;
        return _replace.call(this, url);
      };
      // Trap location.href = 'ad-url' assignments
      var _locHrefDesc = Object.getOwnPropertyDescriptor(Location.prototype, 'href');
      if (_locHrefDesc && _locHrefDesc.set) {
        Object.defineProperty(Location.prototype, 'href', {
          set: function(val) {
            if (_isAd(String(val))) return;
            _locHrefDesc.set.call(this, val);
          },
          get: _locHrefDesc.get,
          configurable: true,
        });
      }
    } catch(e) {}
  } catch(e) {}
})();
true;
`;

/**
 * BrowserTab Component
 * Encapsulates logic for a SINGLE tab's WebView to ensure persistence and state management.
 * Each tab maintains its own WebView instance for proper navigation history.
 */
/** Returns true if the URL or title looks like a Cloudflare bot-verification challenge */
const isCloudflareChallengePage = (url = '', title = '') => {
  if (!url) return false;
  const lowerUrl = url.toLowerCase();
  const lowerTitle = title.toLowerCase();
  return (
    lowerUrl.includes('challenges.cloudflare.com') ||
    lowerUrl.includes('/cdn-cgi/challenge-platform/') ||
    lowerUrl.includes('/cdn-cgi/challenge') ||
    lowerTitle === 'just a moment...' ||
    lowerTitle === 'just a moment'
  );
};

// Chrome-style pull-to-refresh spinner. `pull` is the drag distance reported by
// PULL_TO_REFRESH_SCRIPT; it is driven with setValue so dragging never re-renders the tab.
const PullIndicator = ({ pull, refreshing, theme }) => {
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!refreshing) return undefined;
    spin.setValue(0);
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 800, useNativeDriver: true, easing: (x) => x })
    );
    loop.start();
    return () => loop.stop();
  }, [refreshing, spin]);

  const { colors } = theme;
  const translateY = pull.interpolate({ inputRange: [0, PULL_MAX], outputRange: [-44, PULL_MAX - 44], extrapolate: 'clamp' });
  const opacity = pull.interpolate({ inputRange: [0, 20, PULL_THRESHOLD], outputRange: [0, 0.6, 1], extrapolate: 'clamp' });
  const dragRotate = pull.interpolate({ inputRange: [0, PULL_MAX], outputRange: ['0deg', '360deg'], extrapolate: 'clamp' });
  const spinRotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  // Grey while below the threshold, accent once letting go would refresh.
  const readyOpacity = pull.interpolate({ inputRange: [PULL_THRESHOLD - 1, PULL_THRESHOLD], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.pullIndicator,
        { backgroundColor: colors.surface, opacity, transform: [{ translateY }, { rotate: dragRotate }] },
      ]}
    >
      <Animated.View style={{ transform: [{ rotate: refreshing ? spinRotate : '0deg' }] }}>
        <Ionicons name="refresh" size={22} color={colors.textSecondary} />
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: refreshing ? 1 : readyOpacity }]}>
          <Ionicons name="refresh" size={22} color={colors.accent} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
};

// www.example.com and m.example.com are one site to the user.
const siteOf = (url) => hostOf(url).replace(/^(www|m|mobile)\./, '');

// Memoized: a page reports its title, progress and history several times while loading, and
// every report used to re-render every open tab. Keep all props passed below stable.
const BrowserTab = React.memo(({
  tab,
  isActive,
  userAgent,
  adBlockEnabled,
  enhancedCompatEnabled,
  onUpdateState,
  onLoadEnd,
  onRegisterRef,
  onScroll,
  onChallengeDetected,
  autoHideEnabled,
  onLinkLongPress,
  onOpenWindow,
  backgroundPlayEnabled,
  pullToRefreshEnabled,
  nativeWebViewEnabled,
  onMediaState,
  darkPagesEnabled,
  textZoom,
  onDownload,
  inspectUrl,
  onBlocked,
  userBlockedHosts,
  blockAdult,
  allowedHosts,
  onCheckPage,
  onContinueToSite,
  onFalseAlarm,
  standalone,
  onPageManifest,
  shouldOfferInstall,
  onInstallRequest,
  theme,
  t,
}) => {
  // Engine is fixed for the tab's lifetime: switching would remount the WebView and lose
  // its back/forward history. The Settings switch applies to tabs created after a restart.
  const [Engine] = useState(() => (nativeWebViewEnabled && isNativeWebViewAvailable ? SquareWebView : WebView));
  // Track the navRequestId we last acted on — avoids reloading on WebView-internal
  // URL changes (redirects, link clicks) that also update tab.url in context.
  const lastNavRequestId = useRef(tab.navRequestId || 0);
  const [sourceUrl, setSourceUrl] = useState(tab.url);
  const webViewRef = useRef(null);
  const stayInBrowser = useRef(null);
  const viewTag = useRef(null);
  // The last file link this tab downloaded (native engine), see onFileDownload.
  const downloadUrl = useRef(null);
  // Last SafeSearch redirect, so a site that drops the parameter cannot cause a loop.
  const lastSafeRedirect = useRef(0);

  // { url, reason } while the page is covered because it looks like an adult page.
  const [adultWarning, setAdultWarning] = useState(null);

  const handleAdultCheck = useCallback((page) => {
    const reason = blockAdult ? onCheckPage(page) : null;
    setAdultWarning(reason ? { url: page.url, reason } : null);
    if (reason) {
      webViewRef.current?.injectJavaScript(
        "document.querySelectorAll('video,audio').forEach(function(m) { m.pause(); }); true;"
      );
    }
  }, [blockAdult, onCheckPage]);

  const leaveAdultPage = () => {
    setAdultWarning(null);
    if (tab.canGoBack) webViewRef.current?.goBack();
    else onUpdateState({ url: 'about:blank', canGoBack: false, canGoForward: false }, tab.id);
  };

  // Turned off, or the site was allowed: uncover the page.
  useEffect(() => {
    setAdultWarning((now) => (now && blockAdult && !hostMatches(hostOf(now.url), allowedHosts) ? now : null));
  }, [blockAdult, allowedHosts]);

  // Only push a new URL into the WebView when an explicit external navigation was
  // requested (address bar submit). WebView-internal navigations (redirects, link
  // clicks) change tab.url without bumping navRequestId, so they are ignored here.
  useEffect(() => {
    const reqId = tab.navRequestId || 0;
    if (reqId !== lastNavRequestId.current) {
      lastNavRequestId.current = reqId;
      setSourceUrl(tab.url);
    }
  }, [tab.navRequestId, tab.url]);

  const webViewSource = useMemo(() => ({ uri: sourceUrl }), [sourceUrl]);

  // Load a URL in this tab from inside the page (goes through onShouldStartLoadWithRequest).
  const loadInPage = useCallback((url) => {
    webViewRef.current?.injectJavaScript(`window.location.href = ${JSON.stringify(url)}; true;`);
  }, []);

  /** Offers to open app links (WhatsApp, Play Store, intent://, ...) in their app.
   *  Returns true when the link was taken over and the WebView must not load it. */
  const handleExternalLink = useCallback((url) => {
    const external = getExternalAppLink(url);
    if (!external) return false;
    // After "Stay in browser", let that app's web pages load for a few seconds so the page
    // and its redirects (wa.me -> api.whatsapp.com/send) don't ask again.
    const stayed = stayInBrowser.current;
    if (external.stayUrl && stayed && stayed.label === external.label && Date.now() < stayed.until) {
      return false;
    }
    const stayFor = (label) => { stayInBrowser.current = { label, until: Date.now() + 5000 }; };
    promptOpenInApp(t, external, {
      onStayInBrowser: external.stayUrl ? () => {
        stayFor(external.label);
        loadInPage(external.stayUrl);
      } : null,
      onFallback: (fallbackUrl) => {
        const fallbackApp = getExternalAppLink(fallbackUrl);
        if (fallbackApp) stayFor(fallbackApp.label);
        loadInPage(fallbackUrl);
      },
    });
    return true;
  }, [t, loadInPage]);

  /** A popup the user tapped for while the ad blocker is on, see screens/popupScript.js. */
  const lastPopup = useRef(0);
  const handlePopupRequest = ({ url, token }) => {
    // Only the tab on screen, and one popup at a time.
    if (token !== POPUP_TOKEN || !adBlockEnabled || !isActive || Date.now() - lastPopup.current < 1000) return;
    if (!isPopupAllowed(url, tab.url, isAdHostname)) return;
    lastPopup.current = Date.now();
    if (handleExternalLink(url)) return;
    // Not taken over: a web page gets a new tab, an app scheme (iOS) is loaded in this one.
    if (!/^https?:/i.test(url)) loadInPage(url);
    else if (onOpenWindow) onOpenWindow(url);
  };

  const handleNavigationStateChange = useCallback((navState) => {
    // A late report for a file this tab downloaded must not become the tab's URL again.
    if (navState.url && navState.url === downloadUrl.current) return;
    // Notify parent to update context/tab state (url, canGoBack, canGoForward)
    onUpdateState(navState, tab.id);
    // Another site: uncover it. Within the same site the page's own check decides.
    setAdultWarning((now) => (now && navState.url && hostOf(navState.url) !== hostOf(now.url) ? null : now));
    // Detect Cloudflare challenge page so parent can show an info banner
    if (onChallengeDetected) {
      onChallengeDetected(isCloudflareChallengePage(navState.url, navState.title || ''));
    }
  }, [onUpdateState, onChallengeDetected, tab.id]);

  // Stable ref handler to prevent infinite render loops
  const handleWebViewRef = useCallback((node) => {
    webViewRef.current = node;
  }, []);

  // Flip dark pages on the loaded page right away; new pages get it from the injected script.
  useEffect(() => {
    webViewRef.current?.injectJavaScript(
      `window.__sqSetDark && window.__sqSetDark(${darkPagesEnabled ? 'true' : 'false'}); true;`
    );
  }, [darkPagesEnabled]);

  // Installed sites: the page's messages carry this tab's token, and its own install button
  // needs a tap the app saw.
  const [siteAppToken] = useState(() => Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2));
  const lastTap = useRef(0);

  // How the loaded page started (null until it says), and whether app view already reloaded it.
  const pageStartedStandalone = useRef(null);
  const appReloaded = useRef(false);
  const reloadForAppView = useCallback(() => {
    if (!needsAppReload({
      standalone, startedStandalone: pageStartedStandalone.current, reloaded: appReloaded.current,
    })) return;
    appReloaded.current = true;
    webViewRef.current?.reload();
  }, [standalone]);

  // A loaded page is told when app view starts or ends, and loaded again if it started without.
  useEffect(() => {
    if (!standalone) appReloaded.current = false;
    webViewRef.current?.injectJavaScript(
      `window.__sqSetStandalone && window.__sqSetStandalone(${standalone ? 'true' : 'false'}); true;`
    );
    reloadForAppView();
  }, [standalone, reloadForAppView]);

  // Keep the native request filter in sync with the ad-block setting.
  useEffect(() => {
    setNativeAdBlockEnabled(adBlockEnabled);
  }, [adBlockEnabled]);

  // Register ref with parent only when active status changes
  useEffect(() => {
    if (isActive && webViewRef.current) {
      onRegisterRef(webViewRef.current);
    }
  }, [isActive, onRegisterRef]);

  const [loadProgress, setLoadProgress] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  // Pull-to-refresh (Android; iOS uses the WebView's native pullToRefreshEnabled).
  // The new engine has Android's own pull to refresh; the old one needs the injected gesture script.
  const usePullScript = Platform.OS === 'android' && pullToRefreshEnabled && Engine !== SquareWebView;
  const pullDistance = useRef(new Animated.Value(0)).current;
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const pullRefreshingRef = useRef(false);
  const pullSafetyTimer = useRef(null);

  const hidePullIndicator = useCallback(() => {
    clearTimeout(pullSafetyTimer.current);
    pullRefreshingRef.current = false;
    setPullRefreshing(false);
    Animated.timing(pullDistance, { toValue: 0, duration: 200, useNativeDriver: true }).start();
  }, [pullDistance]);

  const handlePullMessage = useCallback((data) => {
    if (pullRefreshingRef.current) return;
    if (data.type === 'pull') {
      pullDistance.setValue(data.distance || 0);
    } else if (data.refresh) {
      pullRefreshingRef.current = true;
      setPullRefreshing(true);
      Animated.spring(pullDistance, { toValue: PULL_THRESHOLD, useNativeDriver: true, bounciness: 4 }).start();
      webViewRef.current?.reload();
      // onLoadEnd hides it; this covers a reload that never reports back.
      clearTimeout(pullSafetyTimer.current);
      pullSafetyTimer.current = setTimeout(hidePullIndicator, 15000);
    } else {
      Animated.timing(pullDistance, { toValue: 0, duration: 200, useNativeDriver: true }).start();
    }
  }, [pullDistance, hidePullIndicator]);

  useEffect(() => () => clearTimeout(pullSafetyTimer.current), []);

  const adBlockScript = adBlockEnabled ? `
(function() {
  var AD = ${JSON.stringify(AD_DOMAINS)};
  function _isAd(url) {
    try {
      var h = new URL(url, location.href).hostname;
      return AD.some(function(d) { return h === d || h.slice(-(d.length+1)) === '.'+d; });
    } catch(e) { return false; }
  }

  var adSelectors = [
    /* Google Ads */
    '.adsbygoogle','ins.adsbygoogle','[data-ad-client]','[data-ad-slot]',
    '[id^="google_ads_"]','[id^="google_ad_"]','[id^="div-gpt-ad"]',
    /* Generic ad containers */
    '.ad-box','.ad-container','.ad-wrapper','.ad-unit','.ad-zone',
    '.ad-slot','.ad-banner','.ad-space','.ad-section','.ad-block',
    '.banner-ad','.video-ads','.advertisement','.advertisements',
    '[class*="AdWrapper"]','[class*="ad-wrap"]','[id*="adbox"]',
    '[id*="ad-container"]','[id*="ad_container"]',
    '[id*="banner_ad"]','[id*="ad-banner"]','[id*="AdContainer"]',
    /* Native-ad widgets (ExoClick and similar) */
    '[class*="native-widget"]','[class*="exo-native"]','[class*="msg-native"]',
    '[id^="ad_"][id$="_css"]',
    /* Outbrain & Taboola */
    '#outbrain','.outbrain','[id^="outbrain"]',
    '#taboola','.taboola-container','[id^="taboola"]','.widget_taboola',
    /* Sponsored / native ad labels */
    '[id*="sponsored"]','[class*="sponsored-content"]',
    '[class*="native-ad"]','[class*="promoted"]','[class*="promotion"]',
    /* Pop-up / interstitial overlays */
    '[class*="popup-overlay"]','[id*="popup-overlay"]',
    '[class*="interstitial"]','[id*="interstitial"]',
    '[class*="ad-overlay"]','[id*="ad-overlay"]',
    /* Ad iframes */
    'iframe[src*="doubleclick"]','iframe[src*="googlesyndication"]',
    'iframe[src*="adnxs"]','iframe[src*="outbrain"]',
    'iframe[src*="taboola"]','iframe[src*="criteo"]',
    'iframe[src*="advertising.com"]','iframe[src*="openx"]',
    'iframe[id*="google_ads"]',
  ];

  /* Popup ads lock page scrolling while they are open (overflow:hidden, position:fixed on the
     body, "modal-open" style classes). The page's own close code would undo that, but we delete
     the ad instead, so the lock stays and the page can no longer scroll. After removing a big
     layer we undo the lock - only shortly afterwards, and never while another full-screen layer
     (for example a real cookie dialog) is still showing. */
  var _lastOverlayRemoval = 0;
  var LOCK_CLASSES = ['modal-open','no-scroll','noscroll','no_scroll','scroll-lock','scroll-locked',
    'lock-scroll','overflow-hidden','is-locked','popup-open','has-popup','body-fixed'];

  function isBigLayer(el) {
    try {
      var cs = window.getComputedStyle(el);
      if (cs.position !== 'fixed' && cs.position !== 'absolute') return false;
      var r = el.getBoundingClientRect();
      return r.width >= window.innerWidth * 0.6 && r.height >= window.innerHeight * 0.6;
    } catch (e) { return false; }
  }

  function hasFullscreenLayer() {
    var vw = window.innerWidth, vh = window.innerHeight, found = false;
    Array.prototype.slice.call(document.body ? document.body.children : []).forEach(function(el) {
      if (found) return;
      var cs = window.getComputedStyle(el);
      if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') return;
      if (parseFloat(cs.opacity) < 0.05) return;
      var r = el.getBoundingClientRect();
      if (r.width >= vw * 0.9 && r.height >= vh * 0.9) found = true;
    });
    return found;
  }

  function releaseScrollLock() {
    try {
      if (Date.now() - _lastOverlayRemoval > 8000 || hasFullscreenLayer()) return;
      var restoreTop = null;
      [document.documentElement, document.body].forEach(function(el) {
        if (!el) return;
        var cs = window.getComputedStyle(el);
        var fixedBody = el === document.body && cs.position === 'fixed';
        if (cs.overflowY !== 'hidden' && !fixedBody) return;
        if (fixedBody) restoreTop = parseInt(cs.top) || 0;
        LOCK_CLASSES.forEach(function(c) { el.classList.remove(c); });
        ['overflow','overflow-y','position','top','left','right','width'].forEach(function(prop) {
          if (prop === 'overflow' || prop === 'overflow-y' || fixedBody) el.style.removeProperty(prop);
        });
        cs = window.getComputedStyle(el);
        if (cs.overflowY === 'hidden') el.style.setProperty('overflow-y', 'auto', 'important');
        if (el === document.body && cs.position === 'fixed') el.style.setProperty('position', 'static', 'important');
      });
      if (restoreTop) window.scrollTo(0, -restoreTop);
    } catch (e) {}
  }

  function noteOverlayRemoved() {
    _lastOverlayRemoval = Date.now();
    [0, 150, 600, 1500].forEach(function(ms) { setTimeout(releaseScrollLock, ms); });
  }

  function removeAds() {
    adSelectors.forEach(function(s) {
      try {
        document.querySelectorAll(s).forEach(function(el) {
          if (isBigLayer(el)) noteOverlayRemoved();
          el.remove();
        });
      }
      catch(e) {}
    });
  }

  /* Pop-under networks inject a full-viewport layer with a huge z-index (often right after
     the first tap) that either is an invisible click-catcher or holds an ad. Remove those,
     but keep anything that looks like a real dialog (form controls or real text). */
  function removeFullscreenOverlays() {
    try {
      var vw = window.innerWidth, vh = window.innerHeight;
      var nodes = document.body ? document.body.children : [];
      Array.prototype.slice.call(nodes).forEach(function(el) {
        var cs = window.getComputedStyle(el);
        if (cs.position !== 'fixed' && cs.position !== 'absolute') return;
        if ((parseInt(cs.zIndex) || 0) < 1000000) return;
        var r = el.getBoundingClientRect();
        if (r.width < vw * 0.9 || r.height < vh * 0.9) return;
        if (el.querySelector('input, select, textarea, button, form')) return;
        var textLen = (el.innerText || '').trim().length;
        var hasFrame = !!el.querySelector('iframe');
        var hasLink = !!el.querySelector('a[href]');
        if (hasFrame || textLen < 40 || (hasLink && textLen < 200)) { el.remove(); noteOverlayRemoved(); }
      });
    } catch (e) {}
  }
  document.addEventListener('click', function() {
    setTimeout(removeFullscreenOverlays, 60);
    setTimeout(removeFullscreenOverlays, 500);
    setTimeout(removeFullscreenOverlays, 1500);
  }, true);

  removeAds();
  removeFullscreenOverlays();
  setTimeout(removeAds, 800);
  setTimeout(removeAds, 2500);

  /* A popup script may re-apply its scroll lock after we removed the layer */
  try {
    var _lockObserver = new MutationObserver(function() {
      if (Date.now() - _lastOverlayRemoval < 8000) releaseScrollLock();
    });
    [document.documentElement, document.body].forEach(function(el) {
      if (el) _lockObserver.observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
    });
  } catch(e) {}

  /* Watch for dynamically injected ads */
  try {
    var _ovTimer = null;
    new MutationObserver(function() {
      removeAds();
      clearTimeout(_ovTimer);
      _ovTimer = setTimeout(removeFullscreenOverlays, 150);
    }).observe(document.documentElement, { childList: true, subtree: true });
  } catch(e) {}

  /* Block click-through to ad domains AND all target="_blank" pop-up attempts.
     Runs in capture phase so it fires before any page click handler. */
  document.addEventListener('click', function(e) {
    var el = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!el) return;
    var href = el.href || '';
    // Download links may use target="_blank"; those are files, not pop-ups.
    var blocked = _isAd(href) || (el.target === '_blank' && !el.hasAttribute('download'));
    if (blocked) {
      e.preventDefault();
      e.stopImmediatePropagation();
      /* A link that opens a new window goes through the same rules as window.open, including
         the check for a real tap (screens/popupScript.js). Pages often click() such a link
         from a button, so this click itself may be scripted. */
      if (!_isAd(href) && el.target === '_blank' && window.__sqRequestPopup) {
        window.__sqRequestPopup(href);
      }
    }
  }, true);

  /* Remove transparent overlay elements stacked on top of video players.
     These are the "invisible ad link" trick — a zero-opacity <a> covers the
     player so tapping Play actually taps the ad link instead. */
  function removeVideoAdOverlays() {
    var players = document.querySelectorAll(
      'video, [class*="player"], [id*="player"], [class*="Player"], [id*="Player"]'
    );
    players.forEach(function(media) {
      var rect = media.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var cx = rect.left + rect.width / 2;
      var cy = rect.top + rect.height / 2;
      try {
        var stack = document.elementsFromPoint(cx, cy);
        stack.forEach(function(el) {
          if (el === media || el === document.body || el === document.documentElement) return;
          // Only remove elements that sit ABOVE the video and are transparent/invisible
          var s = window.getComputedStyle(el);
          var zIndex = parseInt(s.zIndex) || 0;
          if (zIndex <= 0) return;
          var opacity = parseFloat(s.opacity);
          var bg = s.backgroundColor;
          var isTransparent = opacity < 0.05 ||
            bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)';
          // Must look like a clickable overlay (anchor, or has onclick/href)
          var isClickable = el.tagName === 'A' || el.onclick ||
            el.getAttribute('onclick') || el.getAttribute('href');
          if (isTransparent && isClickable) el.remove();
        });
      } catch(e) {}
    });
  }

  setTimeout(removeVideoAdOverlays, 1200);
  setTimeout(removeVideoAdOverlays, 3000);

  /* Re-run overlay sweep whenever new nodes are added (e.g. lazy-loaded players) */
  try {
    var _overlayTimer = null;
    new MutationObserver(function() {
      clearTimeout(_overlayTimer);
      _overlayTimer = setTimeout(removeVideoAdOverlays, 500);
    }).observe(document.documentElement, { childList: true, subtree: true });
  } catch(e) {}
})();
true;
  ` : '';

  // Scroll tracking script for auto-hide navbar
  const scrollTrackingScript = autoHideEnabled ? `
    (function() {
      let lastScrollY = window.scrollY;
      let scrollTimeout;

      window.addEventListener('scroll', () => {
        const currentScrollY = window.scrollY;
        const scrollDirection = currentScrollY > lastScrollY ? 'down' : 'up';

        // Throttle scroll events
        clearTimeout(scrollTimeout);
        scrollTimeout = setTimeout(() => {
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'scroll',
              direction: scrollDirection,
              scrollY: currentScrollY
            }));
          }
        }, 50);

        lastScrollY = currentScrollY;
      });
    })();
  ` : '';

  const linkLongPressScript = `
    (function() {
      var _sqTimer = null;
      function findAnchor(el) {
        while (el && el !== document.body) {
          if (el.tagName && el.tagName.toLowerCase() === 'a' && el.href) return el;
          el = el.parentElement;
        }
        return null;
      }
      document.addEventListener('touchstart', function(e) {
        var a = findAnchor(e.target);
        if (!a) return;
        _sqTimer = setTimeout(function() {
          window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'linkLongPress',
            url: a.href,
            text: (a.innerText || '').trim().substring(0, 80)
          }));
        }, 500);
      }, { passive: true });
      ['touchmove', 'touchend', 'touchcancel'].forEach(function(ev) {
        document.addEventListener(ev, function() {
          if (_sqTimer) { clearTimeout(_sqTimer); _sqTimer = null; }
        }, { passive: true });
      });
      document.addEventListener('contextmenu', function(e) {
        if (findAnchor(e.target)) e.preventDefault();
      }, true);
    })();
  `;

  return (
    <View
      style={[styles.webviewContainer, { display: isActive ? 'flex' : 'none' }]}
      onTouchEnd={() => { lastTap.current = Date.now(); }}
    >
      <Engine
        ref={handleWebViewRef}
        // Native engine only: app links it refused to load. A web link (Play Store, wa.me) the
        // user already chose to stay on is loaded after all.
        onExternalUrl={({ nativeEvent }) => {
          if (!handleExternalLink(nativeEvent.url) && nativeEvent.web) {
            webViewRef.current?.loadUrl(nativeEvent.url);
          }
        }}
        // Native engine only: a page started a download (Android's download manager has it).
        onFileDownload={({ nativeEvent }) => {
          // Keep the page on screen as the tab's URL, not the file link: a saved file link
          // is loaded again when the app reopens, which downloads the file a second time.
          // A tab opened only for the download has no page and becomes a Home tab.
          if (nativeEvent.pageUrl !== undefined) {
            downloadUrl.current = nativeEvent.url;
            const pageUrl = nativeEvent.pageUrl || 'about:blank';
            if (pageUrl !== tab.url) {
              onUpdateState({
                url: pageUrl,
                canGoBack: nativeEvent.canGoBack,
                canGoForward: nativeEvent.canGoForward,
              }, tab.id);
            }
          }
          ToastAndroid.show(
            nativeEvent.started
              ? t('browser.downloadStarted', { name: nativeEvent.fileName })
              : t('browser.downloadFailed'),
            ToastAndroid.SHORT
          );
        }}
        // Native engine only: pages on these domains can't be opened by tapping a link.
        blockedHosts={adBlockEnabled ? AD_DOMAINS : undefined}
        // Native engine only: the user's block list (react-native-webview checks it in
        // onShouldStartLoadWithRequest below).
        userBlockedHosts={userBlockedHosts}
        blockAdult={blockAdult}
        allowedHosts={allowedHosts}
        onBlockedUrl={({ nativeEvent }) => {
          if (onBlocked) onBlocked(nativeEvent.url, inspectUrl(nativeEvent.url).blocked || 'site');
        }}
        source={webViewSource}
        // Native engine only: a hidden tab whose page died reloads when it is opened again.
        active={isActive}
        style={styles.webview}
        onNavigationStateChange={handleNavigationStateChange}
        onLoadStart={(e) => {
          // The event target is the native view tag the native modules need.
          viewTag.current = e.nativeEvent.target;
          attachToWebView(viewTag.current);
          // The next page reports its own. (The classic engine also fires this for in-page
          // navigation, where no report follows.)
          if (Engine === SquareWebView) {
            onPageManifest(tab.id, null);
            pageStartedStandalone.current = null;
          }
          sitePermissions.forgetRefusals();
          setIsLoading(true);
          setLoadProgress(0.1);
        }}
        onLoadProgress={({ nativeEvent }) => setLoadProgress(nativeEvent.progress)}
        onLoadEnd={(e) => {
          setIsLoading(false);
          setLoadProgress(1);
          if (pullRefreshingRef.current) hidePullIndicator();
          // Re-check CF status after page fully loads (title is available here)
          if (onChallengeDetected) {
            const { url = '', title = '' } = e.nativeEvent;
            onChallengeDetected(isCloudflareChallengePage(url, title));
          }
          onLoadEnd(e, tab.id);
        }}
        onMessage={(event) => {
          try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data.type === 'scroll' && autoHideEnabled && onScroll) {
              onScroll(data.direction, data.scrollY);
            } else if (data.type === 'linkLongPress' && onLinkLongPress) {
              onLinkLongPress(data.url, data.text);
            } else if ((data.type === 'pull' || data.type === 'pullEnd') && usePullScript) {
              handlePullMessage(data);
            } else if (data.type === 'mediaState' && onMediaState) {
              onMediaState(tab.id, data, (js) => evaluateInWebView(viewTag.current, js));
            } else if (data.type === 'adultCheck') {
              handleAdultCheck(data);
            } else if (data.type === 'openWindow') {
              handlePopupRequest(data);
            } else if (data.type === 'download' && onDownload) {
              onDownload(data);
            } else if (data.type === 'siteApp' && data.token === siteAppToken) {
              // The address comes from the WebView, never from the message.
              const pageUrl = event.nativeEvent.url || '';
              const manifest = typeof data.manifest === 'string' && data.manifest.startsWith('https://') ? data.manifest : null;
              onPageManifest(tab.id, manifest && { manifest, pageUrl, title: String(data.title || '') });
              pageStartedStandalone.current = data.standalone === true;
              reloadForAppView(); // it may have been still loading when app view opened
              if (manifest && shouldOfferInstall(pageUrl)) {
                webViewRef.current?.injectJavaScript('window.__sqOfferInstall && window.__sqOfferInstall(); true;');
              }
            } else if (data.type === 'siteAppInstall' && mayInstallFromPage({
              token: data.token, expected: siteAppToken, isActive, lastTap: lastTap.current, now: Date.now(),
            })) {
              lastTap.current = 0; // one request per tap
              onInstallRequest();
            }
          } catch (e) {
            // Ignore non-JSON messages
          }
        }}
        startInLoadingState={false}
        userAgent={userAgent}
        injectedJavaScriptBeforeContentLoaded={
          (enhancedCompatEnabled ? BOT_BYPASS_SCRIPT : 'true;') +
          (adBlockEnabled ? AD_BLOCK_NETWORK_SCRIPT + POPUP_SCRIPT : 'true;') +
          (backgroundPlayEnabled ? BACKGROUND_PLAY_SCRIPT : 'true;') +
          darkPagesScript(darkPagesEnabled) +
          (blockAdult ? ADULT_CHECK_SCRIPT : '') +
          (Platform.OS === 'android' ? DOWNLOAD_SCRIPT + siteAppScript(standalone, siteAppToken) : '')
        }
        injectedJavaScript={
          // Again after load: the before-load injection can miss the new document.
          (adBlockEnabled ? POPUP_SCRIPT : '') + adBlockScript + scrollTrackingScript + linkLongPressScript +
          (usePullScript ? PULL_TO_REFRESH_SCRIPT : '') +
          (backgroundPlayEnabled ? BACKGROUND_PLAY_SCRIPT : '') +
          darkPagesScript(darkPagesEnabled) +
          (blockAdult ? ADULT_CHECK_SCRIPT : '') +
          (Platform.OS === 'android' ? DOWNLOAD_SCRIPT + siteAppScript(standalone, siteAppToken) : '')
        }
        textZoom={textZoom}
        // Shown by react-native-webview for normal (DownloadManager) downloads
        downloadingMessage={t('downloads.started')}
        lackPermissionToDownloadMessage={t('downloads.noPermission')}
        javaScriptEnabled={true}
        allowsFullscreenVideo={true}
        mediaPlaybackRequiresUserAction={false}
        domStorageEnabled={true}
        geolocationEnabled={true}
        allowsBackForwardNavigationGestures={true}
        sharedCookiesEnabled={Platform.OS !== 'web'}
        thirdPartyCookiesEnabled={Platform.OS !== 'web'}
        javaScriptCanOpenWindowsAutomatically={false}
        mixedContentMode="compatibility"
        pullToRefreshEnabled={pullToRefreshEnabled}
        // Popups (window.open / target="_blank") that reach the WebView. With the ad blocker
        // on, popupScript.js takes the main frame's own, so what lands here is from frames
        // (ad pop-unders from cross-origin players) and is dropped.
        // Without this handler Android hands the URL to the system browser.
        onOpenWindow={({ nativeEvent }) => {
          if (adBlockEnabled) return;
          // "Get it on Google Play" badges and the like open in a new window: offer the app
          // instead of opening its web page in a new tab.
          if (handleExternalLink(nativeEvent.targetUrl)) return;
          if (onOpenWindow) onOpenWindow(nativeEvent.targetUrl);
        }}
        // By default react-native-webview only passes http(s) URLs to
        // onShouldStartLoadWithRequest and tries to open everything else itself with
        // Linking.canOpenURL, which is always false on Android 11+ (package visibility) and
        // can't handle intent:// at all, so whatsapp:/intent:/market: buttons did nothing.
        // Let every URL through on Android so handleExternalLink sees them.
        originWhitelist={Platform.OS === 'android' ? ['*'] : undefined}
        onShouldStartLoadWithRequest={(request) => {
          if (BLOCKED_NAV_SCHEMES.includes(getScheme(request.url))) return false;
          if (handleExternalLink(request.url)) return false;
          // Block list and SafeSearch (Android reports only top-frame loads here).
          const verdict = inspectUrl ? inspectUrl(request.url) : {};
          if (verdict.blocked) {
            if (request.isTopFrame !== false && onBlocked) onBlocked(request.url, verdict.blocked);
            return false;
          }
          if (verdict.safeUrl && request.isTopFrame !== false && Date.now() - lastSafeRedirect.current > 3000) {
            lastSafeRedirect.current = Date.now();
            webViewRef.current?.injectJavaScript(`window.location.replace(${JSON.stringify(verdict.safeUrl)}); true;`);
            return false;
          }
          if (!adBlockEnabled) return true;
          try {
            const hostname = new URL(request.url).hostname;
            if (isAdHostname(hostname)) return false;
          } catch (e) {}
          return true;
        }}
      />
      {adultWarning && (
        <AdultWarning
          site={siteOf(adultWarning.url)}
          reason={adultWarning.reason}
          onBack={leaveAdultPage}
          onContinue={() => {
            onContinueToSite(siteOf(adultWarning.url));
            setAdultWarning(null);
          }}
          onFalseAlarm={() => onFalseAlarm(siteOf(adultWarning.url))}
          theme={theme}
          t={t}
        />
      )}
      {/* Thin non-blocking progress bar — replaces full-screen ActivityIndicator overlay
          so Cloudflare challenge pages remain visible and interactive during load */}
      {isLoading && (
        <View style={styles.progressBarTrack} pointerEvents="none">
          <View style={[styles.progressBarFill, { backgroundColor: theme.colors.accent, width: `${Math.round(loadProgress * 100)}%` }]} />
        </View>
      )}
      {usePullScript && <PullIndicator pull={pullDistance} refreshing={pullRefreshing} theme={theme} />}
    </View>
  );
});


const BrowserScreen = ({ navigation }) => {
  const {
    currentUrl,
    setCurrentUrl,
    navigateTo,
    setWebViewRef,
    adBlockEnabled,
    enhancedCompatEnabled,
    backgroundPlayEnabled,
    darkPagesEnabled,
    textZoom,
    pullToRefreshEnabled,
    nativeWebViewEnabled,
    userAgent,
    tabs,
    activeTabIndex,
    restoredTabIds,
    addTab,
    addTabInBackground,
    closeTab,
    setActiveTabIndex,
    updateTabState,
    addHistoryEntry,
    toggleBookmark,
    showTabSwitcher,
    setShowTabSwitcher,
    isDarkMode,
    exitConfirmationEnabled,
    setExitConfirmation,
    urlBarPosition,
    autoHideNavBar,
    timerEnabled,
    limitReached,
    strictMode,
    extensionMs,
    extendTimer,
    setTimerScreenActive,
    scheduleUntil,
    commitment,
    inspectUrl,
    blocking,
    blockedNotice,
    setBlockedNotice,
    language,
    t,
    appView,
    endAppView,
    setPageManifest,
    shouldOfferInstall,
    installSite,
  } = useBrowser();
  const insets = useSafeAreaInsets();
  // An installed site's own pages have no address bar; elsewhere (a payment page) it returns.
  const chromeHidden = !!appView?.inScope;
  const appOrientation = appView?.app.orientation ?? null;
  useEffect(() => setAppOrientation(appOrientation), [appOrientation]);
  const isFocused = useIsFocused();

  const theme = useMemo(() => getTheme(isDarkMode), [isDarkMode]);
  const { colors, spacing, borderRadius, animation, typography } = theme;

  const showSoftOverlay = timerEnabled && limitReached && !strictMode;
  const showStrictWall = timerEnabled && limitReached && strictMode;
  // Hidden while another screen is on top, so the wall's "Settings" button can open Settings.
  const showScheduleWall = !!scheduleUntil && isFocused && !showStrictWall;

  const [requestChange, protectionGate] = useProtectedChange();
  // Sites the user chose to continue to after a warning, until the app closes.
  const continuedSites = useRef([]);

  /** 'label' | 'words' when the page should be covered, else null. */
  const checkPage = useCallback((page) => {
    const host = hostOf(page.url);
    if (hostMatches(host, blocking.allowed)) return null;
    const reason = checkAdultPage(page);
    return reason === 'words' && hostMatches(host, continuedSites.current) ? null : reason;
  }, [blocking.allowed]);

  const continueToSite = useCallback((site) => {
    continuedSites.current.push(site);
  }, []);

  // Never caught again. Weakens the filter, so the commitment lock applies.
  const allowSite = useCallback(
    (site) => requestChange('blocking', { ...blocking, allowed: [...blocking.allowed, site] }),
    [requestChange, blocking]
  );

  // A page (or the address bar) tried to open a blocked site.
  useEffect(() => {
    if (!blockedNotice) return;
    const { url, reason } = blockedNotice;
    const site = siteOf(url);
    const adult = reason === 'adult';
    const allow = {
      text: t('blocking.warnFalseAlarm'),
      style: 'risk',
      onPress: async () => {
        if (await allowSite(site) === 'applied') navigateTo(url);
      },
    };
    showDialog(
      t('blocking.blockedTitle'),
      t(adult ? 'blocking.blockedAdult' : 'blocking.blockedSite', { site }),
      [{ text: t('common.ok') }, ...(adult ? [allow] : [])],
      // One blocked page can be reported twice: by the refused link and by the tab check.
      { icon: 'shield-checkmark-outline', key: `blocked:${site}` },
    );
    setBlockedNotice(null);
  }, [blockedNotice, setBlockedNotice, t, allowSite, navigateTo]);

  const handleBlocked = useCallback((url, reason) => {
    setBlockedNotice({ url, reason });
  }, [setBlockedNotice]);

  const [exitModalVisible, setExitModalVisible] = useState(false);
  const [dontAskAgain, setDontAskAgain] = useState(false);
  const [isCloudflareChallenge, setIsCloudflareChallenge] = useState(false);
  const [linkMenuVisible, setLinkMenuVisible] = useState(false);
  const [longPressedLink, setLongPressedLink] = useState({ url: '', text: '' });


  const handleChallengeDetected = useCallback((detected) => {
    setIsCloudflareChallenge(detected);
  }, []);

  // Tabs that currently have media (playing or paused), most recent last. The foreground
  // service and its media notification follow the tab that is playing (else the last paused).
  const mediaTabs = useRef(new Map());
  const currentMediaTab = useRef(null);
  const askedNotificationPermission = useRef(false);
  permissionText = t;
  useEffect(() => addSitePermissionListener(sitePermissions.handle), []);
  const stopTimer = useRef(null);

  const syncPlayback = useCallback(() => {
    const entries = [...mediaTabs.current.entries()];
    const pick = entries.reverse().find(([, m]) => m.state === 'playing') ||
      [...mediaTabs.current.entries()].reverse()[0];
    clearTimeout(stopTimer.current);
    if (!backgroundPlayEnabled || !pick) {
      currentMediaTab.current = null;
      // Wait before stopping: skipping to the previous video navigates the page, which
      // briefly reports "no media", and the service cannot be restarted from the background.
      stopTimer.current = setTimeout(stopPlaybackService, backgroundPlayEnabled ? 30000 : 0);
      return;
    }
    const [tabId, m] = pick;
    currentMediaTab.current = tabId;
    updatePlayback({
      playing: m.state === 'playing',
      title: m.title,
      artist: m.artist,
      artwork: m.artwork,
      hasPrev: m.hasPrev,
      hasNext: m.hasNext,
      seek: m.seek,
    });
  }, [backgroundPlayEnabled]);

  const handleMediaState = useCallback((tabId, data, inject) => {
    if (data.state === 'none') {
      mediaTabs.current.delete(tabId);
    } else {
      // Re-insert so Map order reflects the most recently updated tab.
      mediaTabs.current.delete(tabId);
      mediaTabs.current.set(tabId, { ...data, inject });
      // Android 13+: without this the service still runs, but its notification is hidden.
      if (data.state === 'playing' && Platform.OS === 'android' && Platform.Version >= 33 &&
          !askedNotificationPermission.current) {
        askedNotificationPermission.current = true;
        PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS').catch(() => {});
      }
    }
    syncPlayback();
  }, [syncPlayback]);

  // Notification / headset buttons -> the page that is playing.
  useEffect(() => addMediaActionListener((action) => {
    const entry = mediaTabs.current.get(currentMediaTab.current);
    if (entry?.inject) {
      entry.inject(`window.__sqMediaControl && window.__sqMediaControl(${JSON.stringify(action)}); true;`);
    }
  }), []);

  // Drop closed tabs and react to the setting being toggled.
  useEffect(() => {
    const ids = new Set(tabs.map(t => t.id));
    mediaTabs.current.forEach((_, id) => { if (!ids.has(id)) mediaTabs.current.delete(id); });
    syncPlayback();
  }, [tabs, syncPlayback]);

  useEffect(() => () => stopPlaybackService(), []);

  // Files a page built itself (blob:/data: links), posted by DOWNLOAD_SCRIPT.
  const handleDownload = useCallback(async (data) => {
    if (Platform.OS !== 'android') return;
    if (data.error) {
      ToastAndroid.show(t(data.error === 'tooLarge' ? 'downloads.tooLarge' : 'downloads.failed'), ToastAndroid.LONG);
      return;
    }
    try {
      const saved = await saveBase64ToDownloads(fileNameFor(data.name, data.mime), data.mime, data.data);
      if (saved) ToastAndroid.show(t('downloads.saved', { name: saved }), ToastAndroid.LONG);
    } catch (e) {
      ToastAndroid.show(t(e && e.message === 'permission' ? 'downloads.noPermission' : 'downloads.failed'), ToastAndroid.LONG);
    }
  }, [t]);

  const handleLinkLongPress = useCallback((url, text) => {
    if (!url || url.startsWith('javascript:')) return;
    setLongPressedLink({ url, text });
    setLinkMenuVisible(true);
  }, []);

  const handleOpenInNewTab = useCallback(() => {
    setLinkMenuVisible(false);
    addTab(longPressedLink.url);
  }, [addTab, longPressedLink.url]);

  const handleOpenInBackground = useCallback(() => {
    setLinkMenuVisible(false);
    addTabInBackground(longPressedLink.url);
  }, [addTabInBackground, longPressedLink.url]);

  const handleCopyLink = useCallback(async () => {
    setLinkMenuVisible(false);
    await Clipboard.setStringAsync(longPressedLink.url);
  }, [longPressedLink.url]);

  const handleShareLink = useCallback(() => {
    setLinkMenuVisible(false);
    Share.share(Platform.OS === 'ios'
      ? { url: longPressedLink.url }
      : { message: longPressedLink.url });
  }, [longPressedLink.url]);

  const handleAddBookmark = useCallback(async () => {
    setLinkMenuVisible(false);
    await toggleBookmark(longPressedLink.url, longPressedLink.text || longPressedLink.url);
  }, [toggleBookmark, longPressedLink]);

  // Animated value for navbar hide/show
  const navbarTranslateY = useRef(new Animated.Value(0)).current;
  const isNavbarVisible = useRef(true);
  const navbarHiddenAt = useRef(0);

  // Animated value for content padding
  const contentPadding = useRef(new Animated.Value(0)).current;
  const contentPaddingBottom = useRef(new Animated.Value(0)).current;

  // Keyboard height tracking for bottom URL bar
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // Calculate URL bar height for content padding (approximately 50-60px)
  const URL_BAR_HEIGHT = Platform.OS === 'ios' ? 60 : 55;
  const statusBarHeight = Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0;
  const totalTopBarHeight = URL_BAR_HEIGHT + statusBarHeight;

  // Room for the bar while it shows, on whichever side it is. (The top always keeps the status
  // bar height.) Home adds its own room at the bottom, so its background runs under the bar.
  const barRoom = useCallback((visible) => ({
    top: urlBarPosition === 'top' && visible && !chromeHidden ? totalTopBarHeight : statusBarHeight,
    bottom: urlBarPosition === 'bottom' && visible && !chromeHidden && currentUrl !== 'about:blank' ? URL_BAR_HEIGHT : 0,
  }), [urlBarPosition, totalTopBarHeight, statusBarHeight, currentUrl, URL_BAR_HEIGHT, chromeHidden]);

  // Track keyboard height for bottom URL bar positioning
  useEffect(() => {
    const keyboardDidShowListener = Keyboard.addListener('keyboardDidShow', (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const keyboardDidHideListener = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
    });

    return () => {
      keyboardDidShowListener.remove();
      keyboardDidHideListener.remove();
    };
  }, []);

  // Refs to track WebViews for all tabs
  const activeWebViewRef = useRef(null);

  // Restored tabs that have been opened this session. A restored tab gets its WebView the
  // first time it is opened and keeps it from then on (unmounting would lose its history).
  const openedTabIds = useRef(new Set());

  // Update global ref when active tab changes.
  // CRITICAL: Check for equality to prevent infinite context updates
  const handleRegisterRef = useCallback((ref) => {
    if (activeWebViewRef.current !== ref) {
      activeWebViewRef.current = ref;
      setWebViewRef(ref);
    }
  }, [setWebViewRef]);

  // Navigation State Handler (Multi-tab aware)
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const handleTabUpdate = useCallback((navState, tabId) => {
    const tab = tabsRef.current.find((item) => item.id === tabId);
    if (!tab) return;
    updateTabState(tabId, {
      canGoBack: navState.canGoBack,
      canGoForward: navState.canGoForward,
      url: navState.url,
      // The title is what the tab switcher shows. Some reports leave it empty while loading.
      title: navState.title || (navState.url === tab.url ? tab.title : ''),
    });
  }, [updateTabState]);

  const handleLoadEnd = useCallback((syntheticEvent, tabId) => {
    const { nativeEvent } = syntheticEvent;
    if (nativeEvent.url && nativeEvent.url !== 'about:blank' && !nativeEvent.url.startsWith('file://')) {
      const title = nativeEvent.title || nativeEvent.url.split('/')[2] || nativeEvent.url;
      addHistoryEntry(nativeEvent.url, title);
    }
  }, [addHistoryEntry]);

  // Handle scroll events for auto-hide navbar
  const handleScroll = useCallback((direction, scrollY) => {
    if (!autoHideNavBar || chromeHidden) return;
    // Only hide after scrolling down a bit (avoid hiding on small scrolls).
    const visible = direction === 'up' ? true : scrollY > 50 ? false : isNavbarVisible.current;
    if (visible === isNavbarVisible.current) return;
    // Hiding the bar makes the page taller. Near its end the page then moves up by itself,
    // which is not the user scrolling back.
    if (visible && Date.now() - navbarHiddenAt.current < 500) return;
    if (!visible) navbarHiddenAt.current = Date.now();
    isNavbarVisible.current = visible;

    const room = barRoom(visible);
    const hidden = urlBarPosition === 'bottom' ? 100 : -100;
    const move = (value, toValue, useNativeDriver) =>
      Animated.timing(value, { toValue, duration: animation.normal, useNativeDriver });
    Animated.parallel([
      move(navbarTranslateY, visible ? 0 : hidden, true),
      move(contentPadding, room.top, false),
      move(contentPaddingBottom, room.bottom, false),
    ]).start();
  }, [autoHideNavBar, chromeHidden, navbarTranslateY, urlBarPosition, contentPadding, contentPaddingBottom, barRoom, animation]);

  // The challenge banner belongs to the page that was showing.
  useEffect(() => {
    setIsCloudflareChallenge(false);
  }, [currentUrl]);

  // Show the bar again on another page or tab, and when its settings change or finish loading.
  const activeTabId = tabs[activeTabIndex]?.id;
  useEffect(() => {
    const room = barRoom(true);
    isNavbarVisible.current = true;
    navbarTranslateY.setValue(0);
    contentPadding.setValue(room.top);
    contentPaddingBottom.setValue(room.bottom);
  }, [activeTabId, autoHideNavBar, barRoom, navbarTranslateY, contentPadding, contentPaddingBottom]);

  // Pause/resume timer when navigating away from the browser screen
  useEffect(() => {
    if (!navigation) return;
    const focusUnsub = navigation.addListener('focus', () => setTimerScreenActive(true));
    const blurUnsub = navigation.addListener('blur', () => setTimerScreenActive(false));
    return () => {
      focusUnsub();
      blurUnsub();
    };
  }, [navigation, setTimerScreenActive]);

  useEffect(() => {
    // Handle Android hardware back button
    const backAction = () => {
      // Strict timer wall / schedule wall — consume back press, do nothing
      if (showStrictWall || showScheduleWall) return true;

      if (showTabSwitcher) {
        setShowTabSwitcher(false);
        return true;
      }

      // The browser stays mounted underneath Settings, History, etc. When another screen
      // is on top, let the navigator pop it (back to where the user came from) instead of
      // handling the gesture as a browser back / exit prompt.
      if (!navigation.isFocused()) return false;

      // In app view, back on the first page leaves to the phone's home screen, like an app.
      if (appView) {
        if (tabs[activeTabIndex]?.canGoBack && activeWebViewRef.current) {
          activeWebViewRef.current.goBack();
        } else {
          endAppView();
          moveToBackground();
        }
        return true;
      }

      // If we have an active webview, try to go back
      if (currentUrl !== 'about:blank' && activeWebViewRef.current) {
        const activeTab = tabs[activeTabIndex];
        if (activeTab && activeTab.canGoBack) {
          activeWebViewRef.current.goBack();
          return true;
        } else {
          // Return to home
          setCurrentUrl('about:blank');
          return true;
        }
      }

      // If we are on Home page (about:blank), ask to exit
      if (currentUrl === 'about:blank') {
        if (!exitConfirmationEnabled) {
          return false; // Exit app
        }
        setExitModalVisible(true);
        return true;
      }

      return false;
    };

    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      backAction
    );

    return () => backHandler.remove();
  }, [navigation, currentUrl, tabs, activeTabIndex, showTabSwitcher, showStrictWall, showScheduleWall, exitConfirmationEnabled, setCurrentUrl, appView, endAppView]);

  return (
    <SafeAreaView
      style={[
        styles.safeArea,
        { backgroundColor: colors.surface },
        // The bottom bar, which normally keeps clear of the system navigation, is gone.
        appView && { paddingBottom: keyboardHeight > 0 ? 0 : insets.bottom },
      ]}
    >
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: colors.groupedBackground }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Address Bar - Top or Bottom based on setting */}
        {urlBarPosition === 'top' && !chromeHidden && (
          <Animated.View
            style={[
              styles.topBar,
              {
                backgroundColor: colors.surface,
                borderBottomColor: colors.separator,
                transform: [{ translateY: navbarTranslateY }]
              }
            ]}
          >
            <AddressBar />
          </Animated.View>
        )}

        {/* Cloudflare challenge info banner — shown when the active tab hits a CF challenge page.
            Floats below the address bar without blocking the WebView content so the user
            can still interact with the Turnstile / IUAM challenge underneath. */}
        {isCloudflareChallenge && (
          <View style={[
            styles.cfBanner,
            urlBarPosition === 'top'
              ? { top: totalTopBarHeight }
              : { bottom: (keyboardHeight || 0) + (Platform.OS === 'ios' ? 80 : 70) },
            { backgroundColor: isDarkMode ? '#2a2000' : '#fff8e1' },
          ]}>
            <Ionicons name="shield-checkmark-outline" size={16} color="#FF9800" />
            <Text style={[styles.cfBannerText, { color: isDarkMode ? '#ffd54f' : '#7a5800' }]}>
              {t('browser.cloudflareVerifying')}
            </Text>
            <TouchableOpacity
              style={styles.cfBannerReload}
              onPress={() => activeWebViewRef.current && activeWebViewRef.current.reload()}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="refresh" size={16} color="#FF9800" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.cfBannerClose}
              onPress={() => setIsCloudflareChallenge(false)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close" size={16} color={isDarkMode ? '#ffd54f' : '#7a5800'} />
            </TouchableOpacity>
          </View>
        )}

        {/* Render Content */}
        <Animated.View
          style={{
            flex: 1,
            paddingTop: contentPadding,
            paddingBottom: contentPaddingBottom,
          }}
        >
          {tabs.map((tab, index) => {
            const isActive = index === activeTabIndex;

            // 1. If it's about:blank and active: Show HomeScreen
            if (tab.url === 'about:blank') {
              if (isActive) return <HomeScreen key={tab.id} bottomInset={urlBarPosition === 'bottom' ? URL_BAR_HEIGHT : 0} />;
              return null; // Don't persist blank tabs
            }

            // Tabs restored from the last session wait until they are opened, like Chrome:
            // loading them all at startup let a hidden YouTube tab start playing and made a
            // tab whose page was a file link download it again.
            if (isActive) openedTabIds.current.add(tab.id);
            if (restoredTabIds.has(tab.id) && !openedTabIds.current.has(tab.id)) return null;

            // 2. If it's a real URL: Render BrowserTab (Persistent)
            return (
              <BrowserTab
                key={tab.id}
                tab={tab}
                isActive={isActive}
                userAgent={userAgent}
                adBlockEnabled={adBlockEnabled}
                enhancedCompatEnabled={enhancedCompatEnabled !== false}
                onUpdateState={handleTabUpdate}
                onLoadEnd={handleLoadEnd}
                onRegisterRef={handleRegisterRef}
                onChallengeDetected={isActive ? handleChallengeDetected : undefined}
                onScroll={handleScroll}
                autoHideEnabled={autoHideNavBar}
                onLinkLongPress={isActive ? handleLinkLongPress : undefined}
                onOpenWindow={isActive ? addTab : undefined}
                backgroundPlayEnabled={backgroundPlayEnabled !== false}
                pullToRefreshEnabled={pullToRefreshEnabled !== false}
                nativeWebViewEnabled={nativeWebViewEnabled === true}
                onMediaState={handleMediaState}
                darkPagesEnabled={darkPagesEnabled}
                textZoom={textZoom}
                onDownload={handleDownload}
                inspectUrl={inspectUrl}
                onBlocked={isActive ? handleBlocked : undefined}
                userBlockedHosts={blocking.sites}
                blockAdult={blocking.adult}
                allowedHosts={blocking.allowed}
                onCheckPage={checkPage}
                onContinueToSite={continueToSite}
                onFalseAlarm={allowSite}
                standalone={isActive && !!appView}
                onPageManifest={setPageManifest}
                shouldOfferInstall={shouldOfferInstall}
                onInstallRequest={installSite}
                theme={theme}
                t={t}
              />
            );
          })}
        </Animated.View>

        {/* Address Bar - Bottom position */}
        {urlBarPosition === 'bottom' && !chromeHidden && (
          <Animated.View
            style={[
              styles.bottomBar,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.separator,
                transform: [{ translateY: navbarTranslateY }],
                bottom: keyboardHeight || 0,
                paddingBottom: keyboardHeight > 0 ? 0 : (Platform.OS === 'ios' ? 10 : 5), // Remove padding when keyboard is open
              }
            ]}
          >
            <AddressBar />
          </Animated.View>
        )}

      </KeyboardAvoidingView>

      <ExitModal
        visible={exitModalVisible}
        onClose={() => setExitModalVisible(false)}
        onConfirm={() => {
          if (dontAskAgain) {
            setExitConfirmation(false);
          }
          BackHandler.exitApp();
        }}
        theme={theme}
        dontAskAgain={dontAskAgain}
        setDontAskAgain={setDontAskAgain}
      />

      <TabSwitcher
        visible={showTabSwitcher}
        onClose={() => setShowTabSwitcher(false)}
        theme={theme}
      />

      <TimerSoftOverlay
        visible={showSoftOverlay}
        onExtend={extendTimer}
        extensionMs={extensionMs}
      />

      <LinkContextMenu
        visible={linkMenuVisible}
        url={longPressedLink.url}
        onClose={() => setLinkMenuVisible(false)}
        onOpenInNewTab={handleOpenInNewTab}
        onOpenInBackground={handleOpenInBackground}
        onCopyLink={handleCopyLink}
        onShare={handleShareLink}
        onAddBookmark={handleAddBookmark}
        theme={theme}
      />

      {protectionGate}

      <TimerStrictWall
        visible={showStrictWall}
        theme={theme}
      />

      <ScheduleWall
        visible={showScheduleWall}
        until={scheduleUntil}
        // Only with the commitment lock off: then the schedule could be removed anyway.
        onOpenSettings={commitment.mode === 'off' ? () => navigation.navigate('Settings') : null}
        language={language}
        theme={theme}
      />
    </SafeAreaView>
  );
};

const ExitModal = ({ visible, onClose, onConfirm, theme, dontAskAgain, setDontAskAgain }) => {
  const { dialog, animation } = theme;
  const { t } = useBrowser();
  return (
    <DialogFrame visible={visible} onClose={onClose} icon="exit-outline" title={t('browser.exitTitle')} message={t('browser.exitMessage')}>
      <Pressable
        style={({ pressed }) => [styles.checkboxContainer, pressed && { opacity: animation.pressOpacity }]}
        onPress={() => setDontAskAgain(!dontAskAgain)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: dontAskAgain }}
      >
        <View style={[styles.checkbox, { borderColor: dialog.go }, dontAskAgain && { backgroundColor: dialog.go }]}>
          {dontAskAgain && <Ionicons name="checkmark" size={16} color={dialog.onGo} />}
        </View>
        <Text style={[styles.checkboxLabel, { color: dialog.textSoft }]}>{t('browser.dontAskAgain')}</Text>
      </Pressable>
      <DialogButton label={t('common.exit')} onPress={onConfirm} tone="danger" />
      <DialogButton label={t('common.cancel')} onPress={onClose} tone="goSoft" />
    </DialogFrame>
  );
};

const TabSwitcher = ({ visible, onClose, theme }) => {
  const { tabs, activeTabIndex, setActiveTabIndex, addTab, closeTab, closeAllTabs, t } = useBrowser();
  const [processingIndex, setProcessingIndex] = useState(null);
  const insets = useSafeAreaInsets();
  const { colors, spacing, borderRadius, animation, iosSheet, typography } = theme;
  const { mounted, translateY, scrimOpacity, panHandlers } = useSheet(visible, onClose, animation);
  const listRef = useRef(null);
  const scrolledToActive = useRef(false);

  useEffect(() => {
    if (!visible) return;
    scrolledToActive.current = false;
    // Reopened while still closing: the list is already there and won't report a new size.
    if (listRef.current) scrollToActiveTab();
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCloseTab = (index) => {
    if (processingIndex !== null) return; // Prevent multiple rapid clicks
    setProcessingIndex(index);
    closeTab(index);
    setTimeout(() => setProcessingIndex(null), 300);
  };

  const handleAddTab = () => {
    if (processingIndex === 'add') return; // Prevent multiple rapid clicks
    setProcessingIndex('add');
    addTab();
    onClose(); // Create the tab AND close the sheet immediately (Chrome/iOS Safari behavior)
    setTimeout(() => setProcessingIndex(null), 300);
  };

  const handleCloseAll = () => {
    if (processingIndex !== null) return;
    showDialog(t('browser.closeAllTitle'), t('browser.closeAllMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('browser.closeAll'),
        style: 'destructive',
        onPress: () => {
          closeAllTabs();
          onClose();
        },
      },
    ]);
  };

  // Open the list with the current tab in view (once per opening; closing tabs later
  // shouldn't make the list jump).
  const scrollToActiveTab = () => {
    if (scrolledToActive.current || !listRef.current) return;
    scrolledToActive.current = true;
    if (activeTabIndex > 0 && activeTabIndex < tabs.length) {
      listRef.current.scrollToIndex({ index: activeTabIndex, viewPosition: 0.5, animated: false });
    }
  };

  // The row isn't laid out yet (long lists render in batches): jump close, then try again.
  const handleScrollToIndexFailed = ({ index, averageItemLength }) => {
    listRef.current?.scrollToOffset({ offset: averageItemLength * index, animated: false });
    setTimeout(() => {
      if (index < tabs.length) {
        listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: false });
      }
    }, 50);
  };

  if (!mounted) return null;

  const hasTabs = tabs.length > 0;
  // Nothing to close when the only tab is an empty Home tab.
  const canCloseAll = tabs.length > 1 || (tabs.length === 1 && tabs[0].url !== 'about:blank');

  return (
    <Modal visible={mounted} transparent={true} animationType="none" onRequestClose={onClose}>
      <View style={styles.sheetOverlay}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim, opacity: scrimOpacity }]}>
          <Pressable {...SHEET_PRESS} style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
        <Animated.View
          style={[
            styles.modalContent,
            {
              backgroundColor: colors.surface,
              borderTopLeftRadius: iosSheet.sheetRadius,
              borderTopRightRadius: iosSheet.sheetRadius,
              paddingBottom: insets.bottom || spacing.lg,
              maxHeight: Dimensions.get('window').height * iosSheet.maxHeightRatio,
              transform: [{ translateY }],
            },
          ]}
        >
          <View style={styles.grabHandle} {...panHandlers}>
            <View style={[styles.grabHandleBar, { width: iosSheet.grabHandleWidth, height: iosSheet.grabHandleHeight, borderRadius: iosSheet.grabHandleRadius, backgroundColor: colors.textTertiary }]} />
          </View>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.text, fontSize: typography.fontSizes.title3 }]}>{t('browser.tabsTitle', { count: tabs.length })}</Text>
            <View style={styles.modalHeaderActions}>
              {canCloseAll && (
                <Pressable {...SHEET_PRESS}
                  style={({ pressed }) => [styles.closeAllButton, pressed && { opacity: animation.pressOpacity }]}
                  onPress={handleCloseAll}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t('browser.closeAll')}
                >
                  <Text style={[styles.closeAllButtonText, { color: colors.danger }]}>{t('browser.closeAll')}</Text>
                </Pressable>
              )}
              <Pressable {...SHEET_PRESS}
                style={({ pressed }) => [styles.sheetCloseButton, pressed && { opacity: animation.pressOpacity }]}
                onPress={onClose}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('nav.back')}
              >
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>
          </View>

          {hasTabs ? (
            <FlatList
              ref={listRef}
              data={tabs}
              keyboardShouldPersistTaps="handled"
              keyExtractor={(item) => item.id}
              onContentSizeChange={scrollToActiveTab}
              onScrollToIndexFailed={handleScrollToIndexFailed}
              renderItem={({ item, index }) => (
                <Pressable {...SHEET_PRESS}
                  style={({ pressed }) => [
                    styles.tabItemCompact,
                    {
                      backgroundColor: activeTabIndex === index ? colors.accentSoft : colors.surfaceAlt,
                      borderColor: activeTabIndex === index ? colors.accent : 'transparent',
                    },
                    pressed && { transform: [{ scale: animation.pressScale }] },
                  ]}
                  onPress={() => {
                    if (processingIndex === null) {
                      setActiveTabIndex(index);
                      onClose();
                    }
                  }}
                  accessibilityState={{ selected: activeTabIndex === index }}
                >
                  <View style={styles.tabInfoCompact}>
                    {item.url === 'about:blank'
                      ? <View style={styles.tabHomeIcon}><Ionicons name="home-outline" size={20} color={colors.textSecondary} /></View>
                      : <SiteIcon url={item.url} size={32} />}
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.tabTitleCompact, { color: colors.text }]} numberOfLines={1}>
                        {item.url === 'about:blank' ? t('browser.homeTab') : item.title || hostOf(item.url)}
                      </Text>
                      {item.url !== 'about:blank' && (
                        <Text style={[styles.tabHost, { color: colors.textSecondary }]} numberOfLines={1}>{hostOf(item.url)}</Text>
                      )}
                    </View>
                  </View>
                  <Pressable {...SHEET_PRESS}
                    style={({ pressed }) => [
                      styles.closeTabButtonCompact,
                      processingIndex === index && { opacity: 0.5 },
                      pressed && { opacity: animation.pressOpacity },
                    ]}
                    onPress={() => handleCloseTab(index)}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('browser.closeTab')}: ${item.url === 'about:blank' ? t('browser.homeTab') : item.title || hostOf(item.url)}`}
                  >
                    <Ionicons name="close" size={20} color={colors.textSecondary} />
                  </Pressable>
                </Pressable>
              )}
              contentContainerStyle={styles.tabListCompact}
            />
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="albums-outline" size={48} color={colors.textTertiary} />
              <Text style={[styles.emptyStateText, { color: colors.textSecondary }]}>
                {t('browser.noTabs')}
              </Text>
            </View>
          )}

          <Pressable {...SHEET_PRESS}
            style={({ pressed }) => [
              styles.newTabButtonCompact,
              { backgroundColor: colors.accent },
              processingIndex === 'add' && { opacity: 0.5 },
              pressed && { transform: [{ scale: animation.pressScale }] },
            ]}
            onPress={handleAddTab}
          >
            <Ionicons name="add" size={20} color={colors.textOnPrimary} />
            <Text style={[styles.newTabButtonTextCompact, { color: colors.textOnPrimary }]}>{t('browser.newTab')}</Text>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
};

const MAX_EXTENSIONS = 3;
const TimerSoftOverlay = ({ visible, onExtend, extensionMs }) => {
  const remaining = MAX_EXTENSIONS - Math.round((extensionMs || 0) / 600000);
  const { t } = useBrowser();

  return (
    <DialogFrame
      visible={visible}
      icon="time-outline"
      tone="danger"
      title={t('browser.limitReached')}
      message={remaining > 0 ? t('browser.limitCanExtend', { count: remaining }) : t('browser.limitNoExtensions')}
    >
      {remaining > 0 && <DialogButton label={t('browser.extendButton')} onPress={onExtend} tone="risk" />}
    </DialogFrame>
  );
};

const getMsUntilMidnight = () => {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  return midnight - now;
};

const TimerStrictWall = ({ visible, theme }) => {
  const [msUntilMidnight, setMsUntilMidnight] = useState(getMsUntilMidnight());
  const { colors } = theme;
  const { t } = useBrowser();

  useEffect(() => {
    if (!visible) return;
    const interval = setInterval(() => {
      setMsUntilMidnight(getMsUntilMidnight());
    }, 1000);
    return () => clearInterval(interval);
  }, [visible]);

  const hours = Math.floor(msUntilMidnight / 3600000);
  const minutes = Math.floor((msUntilMidnight % 3600000) / 60000);
  const seconds = Math.floor((msUntilMidnight % 60000) / 1000);
  const countdown = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  return (
    <Modal visible={visible} transparent={false} animationType="fade" onRequestClose={() => {}}>
      <View style={[styles.timerWall, { backgroundColor: colors.groupedBackground }]}>
        <Ionicons name="lock-closed" size={40} color={colors.accent} />
        <Text style={[styles.timerWallTitle, { color: colors.text }]}>{t('browser.limitReached')}</Text>
        <Text style={[styles.timerWallSubtext, { color: colors.textSecondary }]}>
          {t('browser.strictWall')}
        </Text>
        <Text style={[styles.timerWallCountdown, { color: colors.text }]}>{countdown}</Text>
        <Text style={[styles.timerWallUntil, { color: colors.textSecondary }]}>{t('browser.untilMidnight')}</Text>
      </View>
    </Modal>
  );
};

const ScheduleWall = ({ visible, until, onOpenSettings, language, theme }) => {
  const [now, setNow] = useState(Date.now());
  const { colors, borderRadius, spacing } = theme;
  const { t } = useBrowser();

  useEffect(() => {
    if (!visible) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [visible]);

  if (!until) return null;
  const left = Math.max(0, until.getTime() - now);
  const hours = Math.floor(left / 3600000);
  const minutes = Math.floor((left % 3600000) / 60000);
  const seconds = Math.floor((left % 60000) / 1000);
  const countdown = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  return (
    <Modal visible={visible} transparent={false} animationType="fade" onRequestClose={() => {}}>
      <View style={[styles.timerWall, { backgroundColor: colors.groupedBackground }]}>
        <Ionicons name="moon" size={40} color={colors.accent} />
        <Text style={[styles.timerWallTitle, { color: colors.text }]}>{t('schedules.wallTitle')}</Text>
        <Text style={[styles.timerWallSubtext, { color: colors.textSecondary }]}>
          {t('schedules.wallMessage', { time: formatClock(language, until) })}
        </Text>
        <Text style={[styles.timerWallCountdown, { color: colors.text }]}>{countdown}</Text>
        {onOpenSettings && (
          <TouchableOpacity
            style={[styles.extendButton, { backgroundColor: colors.surface, borderRadius: borderRadius.md, marginTop: spacing.lg }]}
            onPress={onOpenSettings}
            activeOpacity={0.7}
          >
            <Text style={[styles.extendButtonText, { color: colors.accent }]}>{t('schedules.wallSettings')}</Text>
          </TouchableOpacity>
        )}
      </View>
    </Modal>
  );
};

const LinkContextMenu = ({
  visible,
  url,
  onClose,
  onOpenInNewTab,
  onOpenInBackground,
  onCopyLink,
  onShare,
  onAddBookmark,
  theme,
}) => {
  const displayUrl = url.length > 50 ? url.substring(0, 47) + '...' : url;
  const { t } = useBrowser();
  const insets = useSafeAreaInsets();
  const { colors, spacing, animation, iosSheet, typography } = theme;
  const { mounted, translateY, scrimOpacity, panHandlers } = useSheet(visible, onClose, animation);

  const items = [
    { icon: 'open-outline',         label: t('browser.linkOpenNewTab'),     onPress: onOpenInNewTab },
    { icon: 'browsers-outline',     label: t('browser.linkOpenBackground'), onPress: onOpenInBackground },
    { icon: 'copy-outline',         label: t('browser.linkCopy'),           onPress: onCopyLink },
    { icon: 'share-social-outline', label: t('browser.linkShare'),          onPress: onShare },
    { icon: 'bookmark-outline',     label: t('browser.linkAddBookmark'),    onPress: onAddBookmark },
  ];

  if (!mounted) return null;

  return (
    <Modal visible={mounted} transparent={true} animationType="none" onRequestClose={onClose}>
      <View style={styles.sheetOverlay}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim, opacity: scrimOpacity }]}>
          <Pressable {...SHEET_PRESS} style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
        <Animated.View
          style={[
            styles.contextMenuSheet,
            {
              backgroundColor: colors.surface,
              borderTopLeftRadius: iosSheet.sheetRadius,
              borderTopRightRadius: iosSheet.sheetRadius,
              paddingBottom: spacing.lg + insets.bottom,
              transform: [{ translateY }],
            },
          ]}
        >
          <View style={styles.grabHandle} {...panHandlers}>
            <View style={[styles.grabHandleBar, { width: iosSheet.grabHandleWidth, height: iosSheet.grabHandleHeight, borderRadius: iosSheet.grabHandleRadius, backgroundColor: colors.textTertiary }]} />
          </View>
          <View style={[styles.contextMenuHeader, { borderBottomColor: colors.separator }]}>
            <Ionicons name="link" size={14} color={colors.textSecondary} />
            <Text style={[styles.contextMenuUrl, { color: colors.textSecondary, fontSize: typography.fontSizes.footnote }]} numberOfLines={1}>
              {displayUrl}
            </Text>
          </View>
          {items.map(({ icon, label, onPress }) => (
            <Pressable {...SHEET_PRESS}
              key={label}
              style={({ pressed }) => [styles.contextMenuItem, pressed && { backgroundColor: colors.surfaceAlt }]}
              onPress={onPress}
            >
              <Ionicons name={icon} size={20} color={colors.text} style={styles.contextMenuIcon} />
              <Text style={[styles.contextMenuItemText, { color: colors.text }]}>{label}</Text>
            </Pressable>
          ))}
          <Pressable {...SHEET_PRESS}
            style={({ pressed }) => [styles.contextMenuCancel, { borderTopColor: colors.separator }, pressed && { opacity: animation.pressOpacity }]}
            onPress={onClose}
          >
            <Text style={[styles.contextMenuCancelText, { color: colors.accent }]}>{t('common.cancel')}</Text>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: '#f5f5f5',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    ...Platform.select({
      android: {
        elevation: 2,
      },
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
      },
      web: {
        boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
      }
    }),
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    paddingBottom: Platform.OS === 'ios' ? 10 : 5,
    ...Platform.select({
      android: {
        elevation: 2,
      },
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
      },
      web: {
        boxShadow: '0 -1px 2px rgba(0,0,0,0.1)',
      }
    }),
  },
  webviewContainer: {
    flex: 1,
  },
  webview: {
    flex: 1,
  },
  // Thin top progress bar — replaces full-screen loading overlay
  // Uses pointerEvents="none" so it never blocks the page (including CF challenges)
  pullIndicator: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 6,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  progressBarTrack: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: 'transparent',
    zIndex: 5,
  },
  progressBarFill: {
    height: 3,
  },
  // Cloudflare challenge info banner
  cfBanner: {
    position: 'absolute',
    left: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    zIndex: 20,
    gap: 8,
    ...Platform.select({
      android: { elevation: 4 },
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 4 },
    }),
  },
  cfBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  cfBannerReload: {
    padding: 2,
  },
  cfBannerClose: {
    padding: 2,
  },
  // The scrim behind sheets is animated separately, so this one stays clear.
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    padding: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontWeight: '600',
  },
  modalHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  closeAllButton: {
    minHeight: 44,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  closeAllButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  sheetCloseButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  grabHandle: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 8,
  },
  grabHandleBar: {
    backgroundColor: '#ccc',
  },
  tabListCompact: {
    paddingBottom: 16,
  },
  tabItemCompact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 60,
    paddingLeft: 14,
    paddingRight: 4,
    paddingVertical: 6,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1.5,
  },
  tabInfoCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  tabHomeIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabTitleCompact: {
    fontSize: 16,
    lineHeight: 21,
  },
  tabHost: {
    fontSize: 13,
    lineHeight: 18,
  },
  closeTabButtonCompact: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 10,
  },
  newTabButtonCompact: {
    flexDirection: 'row',
    minHeight: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  newTabButtonTextCompact: {
    fontWeight: '600',
    fontSize: 16,
  },
  emptyState: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyStateText: {
    marginTop: 12,
    fontSize: 15,
    textAlign: 'center',
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    minHeight: 44,
    marginBottom: 24,
    paddingLeft: 4,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 2,
    marginRight: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxLabel: {
    fontSize: 14,
  },
  extendButton: {
    width: '100%',
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  extendButtonText: {
    fontWeight: '600',
    fontSize: 16,
  },
  timerWall: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  timerWallTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    textAlign: 'center',
    marginTop: 24,
    marginBottom: 12,
  },
  timerWallSubtext: {
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 40,
  },
  timerWallCountdown: {
    fontSize: 52,
    fontWeight: 'bold',
    fontVariant: ['tabular-nums'],
    letterSpacing: -1,
  },
  timerWallUntil: {
    fontSize: 16,
    marginTop: 4,
  },
  contextMenuSheet: {
    paddingBottom: 24,
    ...Platform.select({
      android: { elevation: 8 },
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.15,
        shadowRadius: 6,
      },
    }),
  },
  contextMenuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  contextMenuUrl: {
    flex: 1,
  },
  contextMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: 20,
    paddingVertical: 15,
  },
  contextMenuIcon: {
    width: 28,
  },
  contextMenuItemText: {
    fontSize: 16,
  },
  contextMenuCancel: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
    paddingTop: 16,
    alignItems: 'center',
  },
  contextMenuCancelText: {
    fontSize: 16,
    fontWeight: '600',
  },
});

export default BrowserScreen;