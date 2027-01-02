/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * Which tapped popups are let through while the ad blocker is on, checked by
 * `npm run check:popups`. Ad pages open popups on any tap, including taps on real buttons,
 * so the tap alone says little; where the popup goes decides:
 *   - a link for an app (WhatsApp, Play Store, tel:, ...): those the app can open are asked
 *     about first
 *   - a page of the site being visited: a new tab
 *   - everything else, including ordinary pages of other sites: stays blocked
 * screens/popupScript.js checks the tap itself.
 */

const webHost = (url) => {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch (e) {
    return null;
  }
};

// Web addresses that belong to an app. Wider than what the "Open in app?" prompt handles:
// wa.me/message/... has no app form and simply opens as a page.
const APP_ADDRESSES = [
  'wa.me/', 'api.whatsapp.com/send', 'chat.whatsapp.com/',
  'play.google.com/store/apps', 'market.android.com/',
];
const NOT_APPS = ['http', 'https', 'javascript', 'data', 'blob', 'file', 'content', 'about'];

const isAppLink = (url) => {
  const scheme = (url.match(/^([a-z][a-z0-9+.-]*):/i) || [])[1]?.toLowerCase();
  if (!scheme) return false;
  if (!NOT_APPS.includes(scheme)) return true;
  const host = webHost(url);
  if (!host) return false;
  const address = host + new URL(url).pathname;
  return APP_ADDRESSES.some((start) => address.startsWith(start));
};

// One host is the other or a subdomain of it. Siblings (a.x.com, b.x.com) don't count:
// without the public suffix list that would also join unrelated sites on shared hosting.
const sameSite = (a, b) => a === b || a.endsWith('.' + b) || b.endsWith('.' + a);

export const isPopupAllowed = (url, pageUrl, isAdHost) => {
  const host = webHost(url);
  if (host && isAdHost(host)) return false;
  if (isAppLink(url)) return true;
  const page = webHost(pageUrl);
  return !!host && !!page && sameSite(host, page);
};
