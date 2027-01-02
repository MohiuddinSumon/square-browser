/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * Checks the rules for installing a site as an app (utils/siteApp.js) and the script that runs
 * in the page (screens/siteAppScript.js). Run with: npm run check:siteapp
 */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import * as s from '../utils/siteApp.js';
import { siteAppScript } from '../screens/siteAppScript.js';

const page = 'https://a.test/login', murl = 'https://a.test/manifest.webmanifest';
const parse = (m) => s.parseManifest(typeof m === 'string' || m === null ? m : JSON.stringify(m), murl, page, 'Title');
const base = { name: 'Books', display: 'standalone', start_url: '/', scope: '/', orientation: 'portrait',
  icons: [{ src: '/i192.png', sizes: '192x192' }, { src: '/m512.png', sizes: '512x512', purpose: 'maskable' }] };

const { app } = parse(base);
assert.deepEqual([app.name, app.startUrl, app.scope, app.orientation], ['Books', 'https://a.test/', 'https://a.test/', 'portrait']);
assert.deepEqual([app.iconUrl, app.maskable], ['https://a.test/m512.png', true]);
assert.equal(app.id, s.makeSiteId('https://a.test/'));
assert.match(app.id, /^[0-9a-f]{16}$/);

// No display means "browser" in the manifest standard.
assert.deepEqual(parse({ ...base, display: 'browser' }), { refused: 'browser' });
assert.deepEqual(parse({ name: 'x' }), { refused: 'browser' });

for (const bad of [null, '<html>', '[]', 'null']) {
  const { app: f } = parse(bad);
  assert.deepEqual([f.name, f.startUrl, f.scope, f.iconUrl], ['Title', page, 'https://a.test/', null]);
}
const odd = parse({ ...base, name: 'n'.repeat(500), start_url: 'https://evil.test/', scope: 'https://evil.test/',
  icons: [{ src: 'http://a.test/i.png', sizes: '512x512' }, { src: '/v.svg', sizes: 'any' }] }).app;
assert.deepEqual([odd.name.length, odd.startUrl, odd.scope, odd.iconUrl], [40, page, 'https://a.test/', null]);
// A start page outside the scope: the scope is ignored.
assert.equal(parse({ ...base, start_url: '/x', scope: '/y/' }).app.scope, 'https://a.test/');
// Relative addresses resolve against the manifest.
const rel = s.parseManifest(JSON.stringify({ ...base, start_url: './home?src=pwa', scope: undefined }),
  'https://a.test/app/m.json', 'https://a.test/app/', 'T').app;
assert.deepEqual([rel.startUrl, rel.scope], ['https://a.test/app/home?src=pwa', 'https://a.test/app/']);
assert.equal(parse({ ...base, orientation: 'landscape-primary' }).app.orientation, 'landscape');
assert.equal(parse({ ...base, orientation: 'any' }).app.orientation, null);

assert.equal(s.inScope('https://a.test/app/1?q=2', 'https://a.test/app/'), true);
for (const out of ['https://b.test/app/', 'http://a.test/app/', 'https://a.test/other', 'about:blank', 'x']) {
  assert.equal(s.inScope(out, 'https://a.test/app/'), false, out);
}

const link = s.buildLaunchLink(app);
assert.ok(link.startsWith('squarebrowser-app://open?'));
assert.deepEqual(s.parseLaunchLink(link), { id: app.id, url: app.startUrl });
assert.equal(s.parseLaunchLink('https://a.test/'), null);
assert.equal(s.parseLaunchLink('squarebrowser-app://open?id=1&url=javascript:alert(1)'), null);
assert.equal(s.parseLaunchLink('squarebrowser-app://open?id=1&url=%E0%A4%A'), null);
assert.equal(s.matchLaunch({ id: app.id, url: app.startUrl }, [app]), app);
assert.equal(s.matchLaunch({ id: app.id, url: 'https://evil.test/' }, [app]), null);
assert.equal(s.matchLaunch({ id: 'nope', url: app.startUrl }, [app]), null);

// What the app does with a link it is opened with.
assert.deepEqual(s.routeLink(link, [app]), { type: 'app', app });
assert.deepEqual(s.routeLink(link, []), { type: 'url', url: app.startUrl }); // forged or forgotten: an ordinary link
assert.deepEqual(s.routeLink('squarebrowser-app://open?junk', [app]), { type: 'ignore' }); // never a web search
assert.deepEqual(s.routeLink('SquareBrowser-App://x', [app]), { type: 'ignore' });
assert.deepEqual(s.routeLink('https://b.test/', [app]), { type: 'url', url: 'https://b.test/' });

const tab = (url, siteApp) => ({ url, siteApp });
assert.equal(s.inAppView(app.id, tab('https://a.test/', app.id)), true);
assert.equal(s.inAppView(app.id, tab('about:blank', app.id)), false);
assert.equal(s.inAppView(null, tab('https://a.test/', undefined)), false);
// Still in app view on a payment page elsewhere: just come to the front.
assert.deepEqual(s.planOpen(app, [tab('https://pay.test/', app.id)], app.id, 0), { type: 'front' });
assert.deepEqual(s.planOpen(app, [tab('https://z.test/'), tab('https://a.test/b', app.id)], null, 0), { type: 'reuse', index: 1 });
assert.deepEqual(s.planOpen(app, [tab('https://pay.test/', app.id)], null, 0), { type: 'new' });
// A page's install request counts only with the tab's own token (an ad frame never sees it),
// from the tab on screen, and right after a real tap.
const ask = { token: 'k', expected: 'k', isActive: true, lastTap: 1000, now: 2000 };
assert.equal(s.mayInstallFromPage(ask), true);
for (const bad of [{ token: 'x' }, { token: undefined }, { isActive: false }, { lastTap: 0, now: 100 }, { now: 7000 }]) {
  assert.equal(s.mayInstallFromPage({ ...ask, ...bad }), false, JSON.stringify(bad));
}

const info = { manifest: 'https://cdn.test/m.json', pageUrl: 'https://a.test/x' };
assert.equal(s.canInstall(info, 'https://a.test/y'), true);
for (const url of ['http://a.test/y', 'https://b.test/', 'about:blank', undefined]) {
  assert.equal(s.canInstall(info, url), false, String(url));
}
assert.equal(s.canInstall({ ...info, manifest: 'http://a.test/m.json' }, 'https://a.test/y'), false);
assert.equal(s.canInstall(undefined, 'https://a.test/y'), false);

// A list that could not be read must never be saved over.
assert.equal(s.mergeSiteApps(null, app), null);
assert.deepEqual(s.mergeSiteApps([], app), [app]);
assert.deepEqual(s.mergeSiteApps([{ id: 'b' }, { id: app.id, name: 'old' }], app), [{ id: 'b' }, app]);

// Sites often ask "am I an app?" only once, as they start. A page that started as an ordinary tab
// is loaded again when app view opens on it: once, and never when we don't know how it started.
const shown = { standalone: true, startedStandalone: false, reloaded: false };
assert.equal(s.needsAppReload(shown), true);
for (const no of [{ standalone: false }, { startedStandalone: true }, { startedStandalone: null }, { reloaded: true }]) {
  assert.equal(s.needsAppReload({ ...shown, ...no }), false, JSON.stringify(no));
}

// --- The page script, run against a minimal fake page. --------------------------------------
const makePage = ({ readyState = 'loading', manifest = '/m.webmanifest', tapped = false } = {}) => {
  const messages = [];
  const bus = new EventTarget();
  const win = {
    messages,
    Event,
    EventTarget,
    addEventListener: bus.addEventListener.bind(bus),
    dispatchEvent: bus.dispatchEvent.bind(bus),
    Promise,
    navigator: { userActivation: { isActive: tapped } },
    location: { href: 'https://a.test/x' },
    document: Object.assign(new EventTarget(), {
      readyState,
      title: 'A',
      querySelector: () => (manifest ? { href: `https://a.test${manifest}` } : null),
    }),
    matchMedia: (query) => ({ media: query, matches: query === '(orientation: portrait)' }),
    ReactNativeWebView: { postMessage: (m) => messages.push(JSON.parse(m)) },
  };
  win.window = win;
  vm.createContext(win);
  return win;
};
const run = (win, standalone) => vm.runInContext(siteAppScript(standalone, 'secret'), win);
const ready = (win) => win.document.dispatchEvent(new Event('DOMContentLoaded'));
const query = '(display-mode: standalone)';

{
  const win = makePage();
  run(win, false);
  const media = win.matchMedia(query);
  assert.equal(media.matches, false);
  assert.equal(win.matchMedia('(orientation: portrait)').matches, true);
  let changes = 0;
  media.addEventListener('change', () => { changes += 1; });
  win.__sqSetStandalone(true);
  win.__sqSetStandalone(true);
  assert.equal(media.matches, true);
  assert.equal(changes, 1);
  run(win, false); // twice registers once
  assert.equal(win.matchMedia(query).matches, true);
  assert.deepEqual(win.messages, []);
  ready(win);
  assert.deepEqual(win.messages, [{ type: 'siteApp', manifest: 'https://a.test/m.webmanifest', title: 'A', standalone: false, token: 'secret' }]);
}
{
  const win = makePage({ readyState: 'complete', manifest: null });
  run(win, true);
  assert.equal(win.matchMedia(query).matches, true);
  assert.deepEqual(win.messages, [{ type: 'siteApp', manifest: null, title: 'A', standalone: true, token: 'secret' }]);
}
{
  const win = makePage();
  run(win, false);
  win.__sqSetStandalone(true);
  ready(win);
  assert.equal(win.messages[0].standalone, false);
}
for (const tapped of [false, true]) {
  const win = makePage({ tapped });
  run(win, false);
  let offer = null;
  let installed = 0;
  win.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; });
  win.addEventListener('appinstalled', () => { installed += 1; });
  win.__sqOfferInstall();
  if (!tapped) {
    await assert.rejects(offer.prompt());
    assert.deepEqual(win.messages, []);
    continue;
  }
  offer.prompt();
  assert.deepEqual(win.messages, [{ type: 'siteAppInstall', token: 'secret' }]);
  win.__sqInstalled();
  assert.equal(JSON.stringify(await offer.userChoice), JSON.stringify({ outcome: 'accepted', platform: 'web' }));
  assert.equal(installed, 1);
}
console.log('siteApp: ok');
