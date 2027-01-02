// Copyright (c) 2025 SquareBrowser Contributors

/**
 * window.open() while the ad blocker is on, injected into the main frame at document start.
 * A popup is only passed to the app ({type:'openWindow', url, token}) right after the user
 * really tapped a control: not on page load, from a timer, on blank page space or on a layer
 * covering the screen (the usual ad click-catcher). The app then decides by destination
 * (utils/popups.js). `token` is a secret of this app run, so that a frame inside the page
 * can't send the message itself.
 *
 * window.open() always returns null, as it did when every popup was blocked.
 */
export const popupScript = (token) => `
(function() {
  // Injected at document start; running twice would forget the tap.
  if (window.__sqPopups) return;
  window.__sqPopups = true;
  var tapTarget = null, tapTime = 0;

  function onTap(e) {
    if (e.isTrusted) { tapTarget = e.target; tapTime = Date.now(); }
  }
  // On window, capturing: runs before any handler of the page can stop the event.
  window.addEventListener('pointerup', onTap, true);
  window.addEventListener('click', onTap, true);

  function coversScreen(el) {
    var r = el.getBoundingClientRect();
    return r.width >= window.innerWidth * 0.9 && r.height >= window.innerHeight * 0.9;
  }

  function isControl(el) {
    var tag = el.tagName;
    if (tag === 'A' || tag === 'BUTTON' || tag === 'SUMMARY') return true;
    if (tag === 'INPUT' && /^(button|submit|image)$/i.test(el.type)) return true;
    var role = el.getAttribute('role');
    return role === 'button' || role === 'link' || el.hasAttribute('onclick');
  }

  function tappedControl(target) {
    var pointer = null;
    for (var el = target; el && el.nodeType === 1; el = el.parentNode) {
      if (isControl(el)) return !coversScreen(el);
      if (window.getComputedStyle(el).cursor === 'pointer') pointer = el;
    }
    // Buttons made of plain elements: the outermost element that still shows a hand cursor.
    return !!pointer && !coversScreen(pointer);
  }

  function request(url) {
    try {
      if (!url || Date.now() - tapTime > 1000 || !tappedControl(tapTarget)) return;
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'openWindow',
        url: new URL(url, document.baseURI).href,
        token: ${JSON.stringify(token)}
      }));
    } catch (e) {}
  }

  // For the ad blocker's handling of target="_blank" links.
  window.__sqRequestPopup = request;
  window.open = function(url) { request(url && String(url)); return null; };
})();
true;
`;
