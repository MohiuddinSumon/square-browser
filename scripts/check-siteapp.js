/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * Checks the rules for installing a site as an app (utils/siteApp.js) and the script that runs
 * in the page (screens/siteAppScript.js). Run with: npm run check:siteapp
 */
import assert from 'node:assert/strict';
import * as s from '../utils/siteApp.js';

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

const tab = (url, siteApp) => ({ url, siteApp });
assert.equal(s.inAppView(app.id, tab('https://a.test/', app.id)), true);
assert.equal(s.inAppView(app.id, tab('about:blank', app.id)), false);
assert.equal(s.inAppView(null, tab('https://a.test/', undefined)), false);
// Still in app view on a payment page elsewhere: just come to the front.
assert.deepEqual(s.planOpen(app, [tab('https://pay.test/', app.id)], app.id, 0), { type: 'front' });
assert.deepEqual(s.planOpen(app, [tab('https://z.test/'), tab('https://a.test/b', app.id)], null, 0), { type: 'reuse', index: 1 });
assert.deepEqual(s.planOpen(app, [tab('https://pay.test/', app.id)], null, 0), { type: 'new' });
console.log('siteApp: ok');
