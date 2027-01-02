/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * The page side of installing a site as an app. It tells the app which web app manifest the page
 * links, and gives the page what installable sites expect from a browser:
 *   - matchMedia('(display-mode: standalone)') is true while the page is in app view
 *     (window.__sqSetStandalone changes it on a loaded page);
 *   - window.__sqOfferInstall() sends `beforeinstallprompt`, so the site's own Install button works;
 *   - window.__sqInstalled() reports that the user accepted.
 * Checked by `npm run check:siteapp`.
 */
export const siteAppScript = (standalone, token) => `
(function() {
  if (window.__sqSetStandalone) return;
  var standalone = ${standalone ? 'true' : 'false'};
  var launched = standalone;
  var token = ${JSON.stringify(String(token))};
  var stringify = JSON.stringify;
  var post = function(message) {
    message.token = token;
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(stringify(message));
  };

  var matchMedia = window.matchMedia;
  var queries = [];
  window.__sqSetStandalone = function(value) {
    if (standalone === !!value) return;
    standalone = !!value;
    queries.forEach(function(query) { query.dispatchEvent(new Event('change')); });
  };
  if (matchMedia) {
    window.matchMedia = function(text) {
      if (!/^\\s*\\(\\s*display-mode\\s*:\\s*standalone\\s*\\)\\s*$/i.test(String(text))) {
        return matchMedia.call(window, text);
      }
      var query = new EventTarget();
      Object.defineProperty(query, 'matches', { get: function() { return standalone; } });
      query.media = String(text);
      query.onchange = null;
      query.addListener = function(listener) { query.addEventListener('change', listener); };
      query.removeListener = function(listener) { query.removeEventListener('change', listener); };
      query.addEventListener('change', function(e) { if (query.onchange) query.onchange(e); });
      queries.push(query);
      return query;
    };
  }

  var accept = null;
  window.__sqOfferInstall = function() {
    var offer = new Event('beforeinstallprompt', { cancelable: true });
    offer.platforms = ['web'];
    offer.userChoice = new Promise(function(resolve) {
      accept = function() { resolve({ outcome: 'accepted', platform: 'web' }); };
    });
    offer.prompt = function() {
      // As in other browsers, only right after the user tapped something on the page.
      var activation = navigator.userActivation;
      if (!activation || !activation.isActive) return Promise.reject(new Error('NotAllowedError'));
      post({ type: 'siteAppInstall' });
      return offer.userChoice;
    };
    window.dispatchEvent(offer);
  };
  window.__sqInstalled = function() {
    if (accept) accept();
    window.dispatchEvent(new Event('appinstalled'));
  };

  var report = function() {
    var link = document.querySelector('link[rel="manifest"]');
    post({ type: 'siteApp', manifest: (link && link.href) || null, title: document.title, standalone: launched });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', report);
  else report();
})();
`;
