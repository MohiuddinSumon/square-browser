// Copyright (c) 2025 SquareBrowser Contributors

/**
 * Injected while "Block Adult Sites" is on. Sends the page's address, title, description,
 * adult rating tag and first few thousand characters to the app, which decides on the phone
 * whether it looks like an adult page (utils/adultText.js). Nothing leaves the device.
 *
 * Text is read node by node with a limit, not with innerText: that forces a full layout,
 * which is slow on long pages.
 */
export const ADULT_CHECK_SCRIPT = `
(function() {
  // Injected both before and after load, like the other page scripts. Main page only.
  if (window.__sqAdultCheck || window.top !== window) return;
  window.__sqAdultCheck = true;
  var LIMIT = 6000, sent = '';

  function meta(selector) {
    var el = document.querySelector(selector);
    return (el && el.getAttribute('content')) || '';
  }

  function readText() {
    var out = '', nodes = 0, node;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (out.length < LIMIT && nodes++ < 5000 && (node = walker.nextNode())) {
      var tag = node.parentNode && node.parentNode.nodeName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEMPLATE') continue;
      var text = node.nodeValue.trim();
      if (text) out += text + ' ';
    }
    return out.slice(0, LIMIT);
  }

  function check() {
    if (!document.body || !window.ReactNativeWebView) return;
    var rating = '';
    document.querySelectorAll('meta[name="rating" i],meta[name="RATING"]').forEach(function(m) { rating += ' ' + m.content; });
    var page = {
      type: 'adultCheck',
      url: location.href,
      title: document.title,
      description: (meta('meta[name="description"]') + ' ' + meta('meta[name="keywords"]')).slice(0, 600),
      label: /\\badult\\b|RTA-5042-1996-1400-1577-RTA/i.test(rating) ? 'adult' : '',
      text: readText()
    };
    var key = JSON.stringify(page);
    if (key === sent) return;
    sent = key;
    window.ReactNativeWebView.postMessage(key);
  }

  function safeCheck() { try { check(); } catch (e) {} }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', safeCheck);
  else safeCheck();
  window.addEventListener('load', function() { setTimeout(safeCheck, 500); });
  // Pages that fill in later, or that change address without loading a new page.
  setTimeout(safeCheck, 4000);
  var seen = location.href + document.title;
  setInterval(function() {
    var now = location.href + document.title;
    if (now === seen) return;
    seen = now;
    setTimeout(safeCheck, 400);
  }, 1000);
})();
true;
`;
