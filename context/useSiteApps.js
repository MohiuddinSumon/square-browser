/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * Sites installed as apps, and "app view": the bars are hidden around the site whose home-screen
 * icon was tapped. The site still runs in an ordinary tab, so every limit applies to it. Rules are
 * in utils/siteApp.js. Used only by BrowserContext; screens go through useBrowser().
 */
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { loadSiteApps, saveSiteApps } from '../utils/storage';
import {
  parseManifest, buildLaunchLink, inScope, inAppView, planOpen, canInstall, mergeSiteApps,
} from '../utils/siteApp';
import { hostOf } from '../utils/url';
import { tileColor } from '../utils/siteColors';
import { showDialog } from '../components/AppDialog';
import {
  canPinShortcut, isShortcutPinned, fetchSiteText, pinShortcut,
  addShortcutPinnedListener, addLauncherOpenListener,
} from '../modules/square-webview';

const newTabId = () => Date.now().toString() + Math.random().toString(36).substr(2, 5);

const useSiteApps = ({
  tabs, activeTabIndex, activeTabIndexRef, setTabs, setActiveTabIndex, tabsInitialized,
  screenUrl, webViewRef, userAgent, setShowTabSwitcher, t,
}) => {
  const [siteApps, setSiteApps] = useState([]);
  const [loaded, setLoaded] = useState(false);
  // Never saved: opening SquareBrowser normally always shows the normal browser.
  const [appViewId, setAppViewId] = useState(null);
  // tab id -> { manifest, pageUrl, title } reported by the page on screen in that tab.
  const [manifests, setManifests] = useState({});
  const [pinSupported] = useState(canPinShortcut);
  const installing = useRef(false);

  // What the stable callbacks below read.
  const latest = useRef({});
  latest.current = {
    tabs, activeTabIndex, siteApps, appViewId, manifests, screenUrl, webViewRef, userAgent, t,
  };

  useEffect(() => {
    loadSiteApps().then((apps) => setSiteApps(Array.isArray(apps) ? apps : [])).finally(() => setLoaded(true));
  }, []);

  const appReady = tabsInitialized && loaded;
  const activeTab = tabs[activeTabIndex] || tabs[0];

  const appView = useMemo(() => {
    const app = siteApps.find((item) => item.id === appViewId);
    if (!app || !inAppView(appViewId, activeTab)) return null;
    return { app, inScope: inScope(activeTab.url, app.scope) };
  }, [siteApps, appViewId, activeTab]);

  // Blocked page, new tab, external link, ...: as soon as the site's tab is not what is on
  // screen, app view is over and the bars are back.
  useEffect(() => {
    if (appViewId && appReady && !inAppView(appViewId, activeTab)) setAppViewId(null);
  }, [appViewId, appReady, activeTab]);

  const endAppView = useCallback(() => setAppViewId(null), []);
  useEffect(() => addLauncherOpenListener(endAppView), [endAppView]);

  const openSiteApp = useCallback((app) => {
    const now = latest.current;
    setShowTabSwitcher(false);
    const plan = planOpen(app, now.tabs, now.appViewId, now.activeTabIndex);
    if (plan.type === 'front') return;
    let index = plan.index;
    if (plan.type === 'reuse') {
      if (!now.screenUrl(now.tabs[index].url)) return; // blocked: the notice says why
    } else {
      const url = now.screenUrl(app.startUrl);
      if (!url) return;
      index = now.tabs.length;
      setTabs([
        ...now.tabs.map((tab) => (tab.siteApp === app.id ? { ...tab, siteApp: undefined } : tab)),
        { id: newTabId(), url, canGoBack: false, canGoForward: false, siteApp: app.id },
      ]);
    }
    // All set in one go, so the effect above never sees a half-made state.
    activeTabIndexRef.current = index;
    setActiveTabIndex(index);
    setAppViewId(app.id);
  }, [activeTabIndexRef, setTabs, setActiveTabIndex, setShowTabSwitcher]);

  const setPageManifest = useCallback((tabId, info) => {
    setManifests((prev) => {
      if (!info?.manifest) {
        if (!prev[tabId]) return prev;
        const next = { ...prev };
        delete next[tabId];
        return next;
      }
      return { ...prev, [tabId]: info };
    });
  }, []);

  const installSite = useCallback(async () => {
    const now = latest.current;
    const tab = now.tabs[now.activeTabIndex];
    const info = tab && now.manifests[tab.id];
    // One at a time, and only for the https site on screen.
    if (installing.current || !canInstall(info, tab?.url)) return;
    installing.current = true;
    const fail = (key) => showDialog(now.t('siteApp.install'), now.t(key), [{ text: now.t('common.ok') }], { key });
    try {
      const fetched = await fetchSiteText(info.manifest, now.userAgent);
      const parsed = parseManifest(fetched?.text ?? null, fetched?.url ?? info.manifest, info.pageUrl, info.title);
      if (parsed.refused) {
        fail('siteApp.notInstallable');
        return;
      }
      const { app } = parsed;
      // Read again: the copy in memory is empty if loading failed at startup.
      const apps = mergeSiteApps(await loadSiteApps(), app);
      // No icon unless its entry is stored, or tapping it would not open the app view.
      if (!apps || !(await saveSiteApps(apps))) {
        fail('siteApp.failed');
        return;
      }
      setSiteApps(apps);
      setTabs((prev) => prev.map((item) => {
        if (item.id === tab.id) return { ...item, siteApp: app.id };
        return item.siteApp === app.id ? { ...item, siteApp: undefined } : item;
      }));
      const host = hostOf(app.startUrl).replace(/^(?:[a-z]{2}|mobile|m)\.(?=[^.]{3,}\.)/, '');
      const accepted = await pinShortcut({
        id: app.id,
        label: app.name,
        iconUrl: app.iconUrl,
        maskable: app.maskable,
        letter: (host.charAt(0) || '?').toUpperCase(),
        color: tileColor(host),
        link: buildLaunchLink(app),
        userAgent: now.userAgent,
      });
      if (!accepted) fail('siteApp.failed');
    } catch (error) {
      console.error('[siteApps] Install failed:', error);
      fail('siteApp.failed');
    } finally {
      installing.current = false;
    }
  }, [setTabs]);

  // The user accepted Android's confirmation: tell the page, if it asked.
  useEffect(() => addShortcutPinnedListener(() => {
    latest.current.webViewRef?.injectJavaScript('window.__sqInstalled && window.__sqInstalled(); true;');
  }), []);

  /** Should this page be told it can be installed? Not when its icon is already there. */
  const shouldOfferInstall = useCallback((url) =>
    pinSupported && url.startsWith('https://') &&
    !latest.current.siteApps.some((app) => inScope(url, app.scope) && isShortcutPinned(app.id)),
  [pinSupported]);

  const info = activeTab && manifests[activeTab.id];
  const canInstallSite = pinSupported && canInstall(info, activeTab?.url);

  return {
    appReady, siteApps, appView, openSiteApp, endAppView, setPageManifest, canInstallSite,
    installSite, shouldOfferInstall,
  };
};

export default useSiteApps;
