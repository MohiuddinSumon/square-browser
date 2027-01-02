/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * Rules for installing a site as an app: what its web app manifest may ask for, which pages
 * belong to it, the link its home-screen icon sends, and what a tap on that icon does.
 * Manifests come from any website, so nothing in one is trusted. Checked by `npm run check:siteapp`.
 */
import { sha256 } from './sha256.js';

const LAUNCH_PREFIX = 'squarebrowser-app://open?';
const MAX_NAME = 40;

export const makeSiteId = (startUrl) => sha256(startUrl).slice(0, 16);

/** The address as a URL if it is https (relative ones resolve against base), else null. */
const secureUrl = (value, base) => {
  if (typeof value !== 'string' || !value) return null;
  try {
    const url = new URL(value, base);
    return url.protocol === 'https:' ? url : null;
  } catch (e) {
    return null;
  }
};

export const inScope = (url, scope) => {
  const page = secureUrl(url);
  const root = secureUrl(scope);
  return !!page && !!root && page.origin === root.origin && page.pathname.startsWith(root.pathname);
};

const parseJson = (text) => {
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch (e) {
    return null;
  }
};

const largestSide = (icon) => Math.max(0, ...String(icon.sizes || '').split(/\s+/).map((size) => parseInt(size, 10) || 0));

/** The biggest icon Android can draw, preferring one made to be cut to any shape. */
const pickIcon = (icons, manifestUrl) => {
  const usable = (Array.isArray(icons) ? icons : [])
    .map((icon) => {
      const url = icon && secureUrl(icon.src, manifestUrl);
      if (!url || /svg/i.test(icon.type || '') || url.pathname.toLowerCase().endsWith('.svg')) return null;
      return { url: url.href, side: largestSide(icon), maskable: String(icon.purpose || '').split(/\s+/).includes('maskable') };
    })
    .filter(Boolean)
    .sort((a, b) => (b.maskable - a.maskable) || (b.side - a.side));
  return usable[0] || null;
};

/**
 * @returns {{app: Object}|{refused: 'browser'}} app = { id, name, startUrl, scope, iconUrl,
 * maskable, orientation }. A manifest that can't be read gives an app made from the page itself.
 */
export const parseManifest = (text, manifestUrl, pageUrl, pageTitle) => {
  const manifest = text ? parseJson(text) : null;
  // The manifest standard's default is "browser": a site has to ask to look like an app.
  if (manifest && !['standalone', 'minimal-ui', 'fullscreen'].includes(manifest.display)) {
    return { refused: 'browser' };
  }
  const page = new URL(pageUrl);
  const own = (value) => {
    const url = manifest ? secureUrl(value, manifestUrl) : null;
    return url && url.origin === page.origin ? url : null;
  };
  const start = own(manifest?.start_url);
  const startUrl = start ? start.href : page.href;
  const asked = own(manifest?.scope)?.href;
  const fallbackScope = manifest ? new URL('.', startUrl).href : `${page.origin}/`;
  const name = [manifest?.name, manifest?.short_name, pageTitle, page.host]
    .map((value) => (typeof value === 'string' ? value.trim() : ''))
    .find(Boolean);
  const icon = manifest ? pickIcon(manifest.icons, manifestUrl) : null;
  return {
    app: {
      id: makeSiteId(startUrl),
      name: name.slice(0, MAX_NAME),
      startUrl,
      scope: asked && inScope(startUrl, asked) ? asked : fallbackScope,
      iconUrl: icon ? icon.url : null,
      maskable: !!icon?.maskable,
      orientation: /^(portrait|landscape)/.exec(manifest?.orientation || '')?.[1] || null,
    },
  };
};

export const buildLaunchLink = (app) =>
  `${LAUNCH_PREFIX}id=${encodeURIComponent(app.id)}&url=${encodeURIComponent(app.startUrl)}`;

export const parseLaunchLink = (link) => {
  if (typeof link !== 'string' || !link.startsWith(LAUNCH_PREFIX)) return null;
  try {
    const query = {};
    link.slice(LAUNCH_PREFIX.length).split('&').forEach((part) => {
      const [key, value = ''] = part.split('=');
      query[key] = decodeURIComponent(value);
    });
    return query.id && secureUrl(query.url) ? { id: query.id, url: query.url } : null;
  } catch (e) {
    return null;
  }
};

/** The installed site an icon tap means, or null if we never pinned that icon. */
export const matchLaunch = (parsed, apps) =>
  apps.find((app) => app.id === parsed.id && app.startUrl === parsed.url) || null;

export const inAppView = (appViewId, tab) =>
  !!appViewId && tab?.siteApp === appViewId && tab.url !== 'about:blank';

/** What a tap on a site's icon does: come to the front, reuse its tab, or open a new one. */
export const planOpen = (app, tabs, appViewId, activeIndex) => {
  // Nothing may reload here: the user can be half-way through a login or payment.
  if (appViewId === app.id && inAppView(appViewId, tabs[activeIndex])) return { type: 'front' };
  const index = tabs.findIndex((tab) => tab.siteApp === app.id && inScope(tab.url, app.scope));
  return index >= 0 ? { type: 'reuse', index } : { type: 'new' };
};

/** What to do with a link the app was opened with. */
export const routeLink = (url, apps) => {
  if (!/^squarebrowser-app:/i.test(url)) return { type: 'url', url };
  const parsed = parseLaunchLink(url);
  if (!parsed) return { type: 'ignore' };
  const app = matchLaunch(parsed, apps);
  return app ? { type: 'app', app } : { type: 'url', url: parsed.url };
};

const TAP_WINDOW_MS = 5000;

/**
 * Whether a page's own install request is honoured. The page script checks for a tap too, but any
 * page or ad frame can send the message itself: the token keeps frames out (scripts run in the top
 * frame only) and the tap is the one the app saw.
 */
export const mayInstallFromPage = ({ token, expected, isActive, lastTap, now }) =>
  token === expected && !!isActive && lastTap > 0 && now - lastTap < TAP_WINDOW_MS;

/** info = what a page reported: { manifest, pageUrl }. Only for the https site on screen. */
export const canInstall = (info, tabUrl) => {
  const tab = secureUrl(tabUrl);
  return !!tab && !!secureUrl(info?.manifest) && secureUrl(info?.pageUrl)?.origin === tab.origin;
};

/** The list with app added, or null when the stored list could not be read. */
export const mergeSiteApps = (stored, app) =>
  Array.isArray(stored) ? [...stored.filter((item) => item.id !== app.id), app] : null;

/**
 * Sites often ask whether they run as an app only once, as they start, so a page that started as
 * an ordinary tab is loaded again when app view opens on it. Once only, and not if the page never
 * said how it started (null).
 */
export const needsAppReload = ({ standalone, startedStandalone, reloaded }) =>
  !!standalone && startedStandalone === false && !reloaded;
