# Install a Site as an App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put a website on the Android home screen and open it like an app, inside SquareBrowser.

**Architecture:** A pinned shortcut sends a launch link to `MainActivity`. The same React tree shows the site's tab with the bars hidden ("app view"), so every limit keeps working. Rules live in a pure `utils/siteApp.js`; the native module only pins, downloads and locks orientation.

**Tech Stack:** React Native 0.86, Expo SDK 57, Kotlin (`modules/square-webview`), `androidx.core` `ShortcutManagerCompat`.

**Spec:** `docs/superpowers/specs/2027-01-02-install-site-app-view-design.md`

## Global Constraints

- Android only. Pinning needs Android 8 (API 26); on older versions, iOS and web nothing new appears.
- History, block list, adult filter, SafeSearch, schedules, time limits and ad blocking apply in app view as in a normal tab.
- A site's icon is downloaded only after the user asks to install. No other favicon requests.
- Storage key `@squarebrowser_site_apps`. Launch link `squarebrowser-app://open?id=<id>&url=<encoded start URL>`.
- Every new string goes into `i18n/en.js`, `ru.js`, `pl.js`, `de.js`, `bn.js`; `npm run check:i18n` passes.
- Never uninstall SquareBrowser or clear its data on the user's phone: its history cannot be recovered. A debug build may not install over the Play build, so use an emulator or a spare device, or ask first.
- Cold-start checks run on a release build; the dev client's launcher can intercept them.
- `URL` in the app is Expo's standards-style polyfill (`expo/src/winter/runtime.native.ts` installs it), so relative resolution matches Node's.
- Popups use `showDialog`, never `Alert.alert`. New source files start with `Copyright (c) 2025 SquareBrowser Contributors`.
- Commit messages name no AI assistant and carry no co-author line. Add only the files a task lists: `app.json`, `package.json` and `package-lock.json` already have the user's uncommitted edits (in Task 2, stage only the new `check:siteapp` line of `package.json`).

## Review Focus

1. Another app sends a forged launch link: it opens as an ordinary link, never in app view (Task 2 test).
2. A broken, huge or cross-origin manifest: safe fallback, nothing outside the page's origin as start or scope (Task 2 test).
3. A page calls `prompt()` without a tap, or a background tab asks to install: nothing happens (Task 3 test, Task 7 step).
4. The icon is tapped while a login page outside the scope is open: nothing reloads (Task 2 test).
5. The installed start page is later put on the block list: the blocked notice shows and app view is not entered (Task 5 step).

## File map

| File | Responsibility |
|---|---|
| `utils/siteApp.js` (new) | Manifest rules, scope, launch link, what an icon tap does |
| `scripts/check-siteapp.js` (new) | Tests for the above and the page script |
| `screens/siteAppScript.js` (new) | Page side: report manifest, install event, standalone answer |
| `modules/square-webview/.../SiteShortcuts.kt` (new) | Pin, fetch, icons |
| `SquareWebViewModule.kt`, `index.js` | Expose the native functions |
| `utils/storage.js`, `context/BrowserContext.js` | Installed sites and app view state |
| `App.js` | Launch link handling, bottom bar |
| `screens/BrowserScreen.js`, `components/AddressBar.js` | App view layout, Back, button, page messages |

Start on a branch: `git checkout -b feature/install-site-app-view`.

---

### Task 1: Can the app tell its own icon from a site icon? (phone check)

**Files:**
- Modify: `modules/square-webview/android/src/main/java/expo/modules/squarewebview/SquareWebViewModule.kt`, `modules/square-webview/index.js`, `App.js` (temporary log)

**Interfaces:**
- Produces: event `onLauncherOpen`; `addLauncherOpenListener(handler: () => void): () => void` (no-op unsubscribe without the module).

- [ ] **Step 1:** Add `Events("onLauncherOpen")` and `OnNewIntent { intent -> if (intent.action == Intent.ACTION_MAIN) sendEvent("onLauncherOpen", emptyMap<String, Any>()) }`. Export the listener; log from `App.js`.
- [ ] **Step 2:** Build on a phone: `npx expo prebuild --clean`, then `npm run android`.
- [ ] **Step 3:** Run `adb shell am start -a android.intent.action.VIEW -d https://example.com -n com.squarebrowser.app/.MainActivity`, press Home, tap SquareBrowser's icon. Repeat after swiping the app away from recents before the `adb` command.
- [ ] **Step 4:** Record the result under "To confirm on a phone" in the spec. Log appears both times: keep the event. Otherwise: remove it, and Task 6 adds the "show bars" button. Remove the temporary log either way.
- [ ] **Step 5:** Commit the module files and spec: `Detect opening from the launcher icon`.

### Task 2: Site app rules

**Files:**
- Create: `utils/siteApp.js`, `scripts/check-siteapp.js`
- Modify: `package.json` (`"check:siteapp": "node scripts/check-siteapp.js"`)

**Interfaces:**
- Consumes: `sha256` from `./sha256.js` (keep the `.js`, Node runs the check).
- Produces:
  - `makeSiteId(startUrl): string` (first 16 hex characters of the SHA-256)
  - `parseManifest(text: string|null, manifestUrl, pageUrl, pageTitle): { app } | { refused: 'browser' }`, `app = { id, name, startUrl, scope, iconUrl: string|null, maskable: boolean, orientation: 'portrait'|'landscape'|null }`
  - `inScope(url, scope): boolean` (same origin and the path starts with the scope's path)
  - `buildLaunchLink(app): string`, `parseLaunchLink(link): { id, url } | null`, `matchLaunch(parsed, apps): app | null`
  - `inAppView(appViewId, tab): boolean` (`tab.siteApp === appViewId`, id set, URL not `about:blank`)
  - `planOpen(app, tabs, appViewId, activeIndex): { type: 'front' } | { type: 'reuse', index } | { type: 'new' }`

- [ ] **Step 1: Write the failing test**

```js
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

// No display means "browser" in the manifest standard.
assert.deepEqual(parse({ ...base, display: 'browser' }), { refused: 'browser' });
assert.deepEqual(parse({ name: 'x' }), { refused: 'browser' });

for (const bad of [null, '<html>', '[]', 'null']) {
  const { app: f } = parse(bad);
  assert.deepEqual([f.name, f.startUrl, f.scope, f.iconUrl], ['Title', page, 'https://a.test/', null]);
}
const odd = parse({ ...base, name: 'n'.repeat(500), start_url: 'https://evil.test/', scope: 'https://evil.test/',
  icons: [{ src: 'http://a.test/i.png', sizes: '512x512' }] }).app;
assert.deepEqual([odd.name.length, odd.startUrl, odd.scope, odd.iconUrl], [40, page, 'https://a.test/', null]);
// A start page outside the scope: the scope is ignored.
assert.equal(parse({ ...base, start_url: '/x', scope: '/y/' }).app.scope, 'https://a.test/');

assert.equal(s.inScope('https://a.test/app/1?q=2', 'https://a.test/app/'), true);
for (const out of ['https://b.test/app/', 'http://a.test/app/', 'https://a.test/other', 'about:blank', 'x']) {
  assert.equal(s.inScope(out, 'https://a.test/app/'), false, out);
}

const link = s.buildLaunchLink(app);
assert.ok(link.startsWith('squarebrowser-app://open?'));
assert.deepEqual(s.parseLaunchLink(link), { id: app.id, url: app.startUrl });
assert.equal(s.parseLaunchLink('https://a.test/'), null);
assert.equal(s.parseLaunchLink('squarebrowser-app://open?id=1&url=javascript:alert(1)'), null);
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
```

- [ ] **Step 2:** Run `npm run check:siteapp`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `utils/siteApp.js`. Rules beyond the test: only `https` pages, start URLs and icons; name is `name`, else `short_name`, else page title, else host, trimmed to 40. `orientation` is reduced to its `portrait`/`landscape` prefix, else `null`. Icon choice: largest maskable PNG/WebP/JPEG, else largest other (skip SVG). Default scope for a valid manifest is the start URL up to its last `/`.
- [ ] **Step 4:** Run `npm run check:siteapp`. Expected: `siteApp: ok`.
- [ ] **Step 5:** Commit: `Add rules for installing a site as an app`.

### Task 3: Page script

**Files:**
- Create: `screens/siteAppScript.js`
- Modify: `scripts/check-siteapp.js`

**Interfaces:**
- Produces: `siteAppScript(standalone: boolean): string`. In the page: `window.__sqSetStandalone(bool)`, `window.__sqOfferInstall()`, `window.__sqInstalled()`. Messages: `{ type: 'siteApp', manifest: string|null, pageUrl, title }` at `DOMContentLoaded`; `{ type: 'siteAppInstall' }`.

- [ ] **Step 1: Write the failing test.** Run the string with `node:vm` against a fake `window` (an `EventTarget` with `matchMedia`, `navigator.userActivation`, `document.querySelector`, `location.href`, `ReactNativeWebView.postMessage` collecting messages). Assert:
  - `matchMedia('(display-mode: standalone)').matches === false` for `siteAppScript(false)`, `true` for `siteAppScript(true)`; another query returns the original result.
  - after `__sqSetStandalone(true)` the same object reads `true` and a `change` listener ran once.
  - `DOMContentLoaded` posts `siteApp` with the manifest `href`, or `null` without a link.
  - `__sqOfferInstall()` dispatches `beforeinstallprompt` with a `prompt` function; `prompt()` with `userActivation.isActive = false` rejects and posts nothing; with `true` it posts exactly `{"type":"siteAppInstall"}`.
  - `__sqInstalled()` resolves `userChoice` to `{ outcome: 'accepted', platform: 'web' }` and dispatches `appinstalled`.
  - if `document.readyState` is not `loading`, `siteApp` is posted at once.
  - running the script twice registers once.
- [ ] **Step 2:** `npm run check:siteapp`. Expected: FAIL.
- [ ] **Step 3:** Implement. Without `navigator.userActivation`, `prompt()` rejects.
- [ ] **Step 4:** `npm run check:siteapp`. Expected: `siteApp: ok`.
- [ ] **Step 5:** Commit: `Add the page script for installable sites`.

### Task 4: Native shortcuts and orientation

**Files:**
- Create: `modules/square-webview/android/src/main/java/expo/modules/squarewebview/SiteShortcuts.kt`
- Modify: `SquareWebViewModule.kt`, `modules/square-webview/index.js`

**Interfaces (JS, each safe when the native module is missing):**
- `canPinShortcut(): boolean`, `isShortcutPinned(id): boolean`
- `fetchSiteText(url, userAgent): Promise<{ text, url } | null>`: https only, WebView cookies, 10 s, 512 KB cap; `url` is the address after redirects.
- `pinShortcut({ id, label, iconUrl, maskable, letter, color, link, userAgent }): Promise<boolean>`
- `addShortcutPinnedListener((e: { id }) => void): () => void`
- `setAppOrientation('portrait' | 'landscape' | null): void`
- `moveToBackground(): void` (`moveTaskToBack(true)`, so the activity and the page survive)

- [ ] **Step 1:** Implement `SiteShortcuts.kt`: `ShortcutManagerCompat` (support check also requires API 26; pinned list via `FLAG_MATCH_PINNED`). The intent is `ACTION_VIEW` of `link` with the component from `getLaunchIntentForPackage`, so no other app can receive it. Icon: download off the main thread (https, 2 MB cap, decode sampled to about 432 px); `createWithAdaptiveBitmap` when maskable, else `createWithBitmap`; on any failure draw a `color` square with `letter` in white. Success callback: a not-exported broadcast receiver registered once, `PendingIntent` with `setPackage`, `FLAG_IMMUTABLE | FLAG_UPDATE_CURRENT`, the id as extra; it sends `onShortcutPinned`.
- [ ] **Step 2:** `setAppOrientation` on the main queue sets `currentActivity.requestedOrientation` to `SENSOR_PORTRAIT`, `SENSOR_LANDSCAPE` or `UNSPECIFIED`.
- [ ] **Step 3:** Expose in the module and `index.js`, including `moveToBackground`.
- [ ] **Step 4:** `npm run android`. Expected: builds, app starts, browsing unchanged.
- [ ] **Step 5:** Commit: `Pin site shortcuts from the native module`.

### Task 5: Installed sites, app view state and launch

**Files:**
- Modify: `utils/storage.js`, `context/BrowserContext.js`, `App.js`, `i18n/*.js`

**Interfaces:**
- Consumes: Tasks 2 and 4.
- Produces:
  - `loadSiteApps(): Promise<app[]>`, `saveSiteApps(apps)` in storage
  - from `useBrowser()`: `tabsInitialized`, `appView: { app, inScope: boolean } | null`, `openSiteApp(app)`, `endAppView()`, `setPageManifest(tabId, info: { manifest, pageUrl, title } | null)`, `canInstallSite: boolean`, `installSite(): Promise<void>`

- [ ] **Step 1:** Load the sites inside `loadInitialData` before `setTabsInitialized(true)`. `appViewId` is state only, never saved. An effect clears it when `inAppView(appViewId, activeTab)` is false; `openSiteApp` sets tabs and id in one update so this cannot fire in between. `navigateTo` calls `endAppView()`.
- [ ] **Step 2:** `openSiteApp` follows `planOpen`. For `new`, pass the start URL through `screenUrl`; if it returns `null`, stop (the blocked notice is already up). The new tab carries `siteApp: app.id` and other tabs lose that mark. Close the tab switcher.
- [ ] **Step 3:** `installSite`: fetch the manifest, `parseManifest`; on `refused` show `siteApp.notInstallable`; else upsert into the list, mark the active tab, `pinShortcut` with `letter`/`color` from the host (`tileColor`). If pinning returns false show `siteApp.failed`. On `onShortcutPinned`, inject `window.__sqInstalled && window.__sqInstalled(); true;`. `canInstallSite` = `canPinShortcut()`, https page, and a reported manifest.
- [ ] **Step 4:** `App.js` `UrlHandler`: do nothing until `tabsInitialized`; read `getInitialURL()` once per mount (a `useRef`, not a module flag: if Android recreates the activity, an icon tap arrives only this way). Every path still calls `navigation.navigate('Browser')`. Each link: `parseLaunchLink` then `matchLaunch` → `openSiteApp`; an unmatched launch link → `navigateToNewTab(parsed.url)`; a `squarebrowser-app:` link that does not parse is ignored; anything else as today. Drop the 100 ms delays. Call `endAppView` from `addLauncherOpenListener` if Task 1 kept it. Hide `CustomBottomNav` while `appView`.
- [ ] **Step 5:** Strings `siteApp.install`, `siteApp.notInstallable`, `siteApp.failed`, `siteApp.showBars` in five languages (drop `showBars` if Task 1 kept the event). `npm run check:i18n` and `check:storage` pass.
- [ ] **Step 6:** Commit: `Open installed sites in app view`.

### Task 6: App view screen and install button

**Files:**
- Modify: `screens/BrowserScreen.js` (layout, `backAction`), `components/AddressBar.js`

**Interfaces:**
- Consumes: Task 5; `setAppOrientation`.

- [ ] **Step 1:** `const chromeHidden = !!appView?.inScope`. When true render neither address bar, `barRoom` reserves only the status bar, and scroll auto-hide is ignored. Whenever `appView` is set, the screen adds `insets.bottom` padding (the bottom bar that did this is gone). The Home screen is never reachable in app view (Task 5 clears it).
- [ ] **Step 2:** `backAction`, after the wall and tab switcher checks: in app view with `canGoBack` go back; otherwise `endAppView(); moveToBackground(); return true`.
- [ ] **Step 3:** One effect: `setAppOrientation(appView ? appView.app.orientation : null)`.
- [ ] **Step 4:** `AddressBar`: hide `TimerChip` in app view; when `canInstallSite && !appView` show an `add-circle-outline` button before reload, label `siteApp.install`, calling `installSite`.
- [ ] **Step 5 (only if Task 1 removed the event):** a 44 px round button at the top right of app view, label `siteApp.showBars`, calling `endAppView`.
- [ ] **Step 6:** On a phone, with both engines and both address bar positions: install `https://read.minibooksbd.com/`, open from the icon, check no bars, portrait, Back on the first page, another origin shows the address bar, strict time-limit wall still covers the page. On a release build: cold start from the icon, Back, tap the icon again and the same page is there; with the host on the block list the notice shows and the bars stay; ordinary links still open cold and warm.
- [ ] **Step 7:** Commit: `Add app view and the install button`.

### Task 7: The site's own button, and docs

**Files:**
- Modify: `screens/BrowserScreen.js` (`BrowserTab`), `CLAUDE.md`

**Interfaces:**
- Consumes: `siteAppScript`, `setPageManifest`, `installSite`, `isShortcutPinned`.

- [ ] **Step 1:** Add `siteAppScript(standalone)` to `injectedJavaScriptBeforeContentLoaded` (Android), where `standalone` is a new stable boolean prop: app view is on for this tab. The native engine re-registers a changed start script for the next load; also inject `window.__sqSetStandalone && window.__sqSetStandalone(<bool>); true;` when it changes, as dark pages does.
- [ ] **Step 2:** `siteApp` message → `setPageManifest(tab.id, data)`; clear it in `onLoadStart`. Use `event.nativeEvent.url` as `pageUrl`, never the message's own (a page can forge it). Then, if the page is https, pinning is supported and no stored site that covers the page is pinned, inject `window.__sqOfferInstall && window.__sqOfferInstall(); true;`.
- [ ] **Step 3:** `siteAppInstall` message → `installSite()` only when `isActive`. A page can post this without a tap, so `installSite` ignores calls while one is running and for 10 s after.
- [ ] **Step 4:** On a phone: the Mini Books "ইনস্টল করুন" button opens Android's confirmation; accepting hides the card; app view shows no install card. Log in on a Cloudflare site and on OLX. On the classic engine the button may be missing if the script runs late: note the result in the spec.
- [ ] **Step 5:** `CLAUDE.md`: add the storage key, an "Installed sites (app view)" section, `check:siteapp`, and that the icon download on install is the one exception to "never fetch favicons".
- [ ] **Step 6:** `npm run check:siteapp && npm run check:i18n && npm run check:storage`, then `cd android && ./gradlew bundleRelease` (release shrinking must not break the receiver) and repeat the Task 6 phone check on the release build.
- [ ] **Step 7:** Commit: `Let a site's own Install button work`.
