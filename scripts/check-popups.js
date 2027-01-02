/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * Checks which popups get through the ad blocker (utils/popups.js, screens/popupScript.js).
 * Run with: npm run check:popups
 */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { isPopupAllowed } from '../utils/popups.js';
import { popupScript } from '../screens/popupScript.js';

// Destination rules
const isAdHost = (h) => h === 'popads.net' || h.endsWith('.popads.net');
const page = 'https://read.example.com/login';
const allowed = (url, from = page) => isPopupAllowed(url, from, isAdHost);

assert.ok(allowed('https://wa.me/8801000000000'));
assert.ok(allowed('whatsapp://send?phone=1'));
assert.ok(allowed('https://wa.me/message/ABC'));
assert.ok(allowed('https://play.google.com/store/apps/dev?id=1'));
assert.ok(allowed('https://play.google.com/store/apps'));
assert.ok(allowed('tel:123'));
assert.ok(!allowed('https://play.google.com/about'));
assert.ok(!allowed('https://evil.example.org/wa.me/'));
assert.ok(allowed('https://read.example.com/help'));
assert.ok(allowed('https://www.read.example.com/help'));
assert.ok(allowed('https://example.com/help'));
assert.ok(allowed('https://pay.read.example.com/'));
assert.ok(!allowed('https://other.example.org/'));
assert.ok(!allowed('https://shop.example.com/'), 'sibling subdomain');
assert.ok(!allowed('https://notexample.com/', 'https://example.com/'));
assert.ok(!allowed('https://popads.net/x'));
assert.ok(!allowed('https://popads.net/x', 'https://popads.net/'), 'ad host even from its own page');
assert.ok(!allowed('https://example.com/', 'about:blank'));
assert.ok(!allowed('javascript:alert(1)'));
assert.ok(!allowed('file:///sdcard/x', 'file:///sdcard/y'));
assert.ok(!allowed('not a url'));

// The page script, against a minimal fake page
const load = () => {
  const listeners = {};
  const sent = [];
  let now = 100000;
  const window = {
    innerWidth: 400,
    innerHeight: 800,
    addEventListener: (type, fn) => { listeners[type] = fn; },
    getComputedStyle: (el) => ({ cursor: el.cursor || 'auto' }),
    ReactNativeWebView: { postMessage: (m) => sent.push(JSON.parse(m)) },
  };
  vm.runInNewContext(popupScript('secret'), {
    window, URL, document: { baseURI: page }, Date: { now: () => now },
  });
  const tap = (target, isTrusted = true) => listeners.click({ target, isTrusted });
  return { window, sent, tap, wait: (ms) => { now += ms; } };
};
const element = (tagName, { parent = null, attrs = {}, cursor, width = 100, height = 40 } = {}) => ({
  nodeType: 1,
  tagName,
  parentNode: parent,
  cursor,
  getAttribute: (n) => attrs[n] ?? null,
  hasAttribute: (n) => n in attrs,
  getBoundingClientRect: () => ({ width, height }),
});
const body = element('BODY', { width: 400, height: 800 });
const button = element('BUTTON', { parent: body });
const opens = (target, { trusted = true, delay = 0 } = {}) => {
  const p = load();
  if (target) p.tap(target, trusted);
  p.wait(delay);
  assert.equal(p.window.open('https://wa.me/1', '_blank', 'noopener'), null);
  return p.sent.length;
};

assert.equal(opens(button), 1);
assert.equal(opens(element('SPAN', { parent: button })), 1, 'inside a button');
assert.equal(opens(element('DIV', { parent: body, attrs: { role: 'link' } })), 1);
assert.equal(opens(element('DIV', { parent: body, cursor: 'pointer' })), 1);
assert.equal(opens(null), 0, 'no tap: page load or timer');
assert.equal(opens(button, { trusted: false }), 0, 'scripted click');
assert.equal(opens(button, { delay: 1500 }), 0, 'long after the tap');
assert.equal(opens(element('DIV', { parent: body })), 0, 'blank page space');
assert.equal(opens(element('A', { parent: body, width: 400, height: 800 })), 0, 'click-catcher layer');
assert.equal(opens(element('DIV', {
  parent: element('DIV', { parent: body, cursor: 'pointer', width: 400, height: 800 }),
  cursor: 'pointer',
})), 0, 'inside a pointer layer covering the screen');

const p = load();
p.tap(button);
p.window.open('/help');
p.window.open('');
p.window.open();
assert.deepEqual(p.sent, [{ type: 'openWindow', url: 'https://read.example.com/help', token: 'secret' }]);

console.log('Popup rules OK');
