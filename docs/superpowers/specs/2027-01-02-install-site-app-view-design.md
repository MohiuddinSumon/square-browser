# Install a site as an app (app view)

Status: approved 2027-01-02

## Why

Chrome and Brave can put a site on the home screen and open it like an app. SquareBrowser can't.
WebView only draws pages; the install feature has to be built by the browser.

## Goals

- On a site that supports it, one tap puts its icon on the phone's home screen.
- The icon opens the site with no address bar or bottom bar.
- History, block list, adult filter, SafeSearch, schedules, time limits and ad blocking apply
  exactly as in a normal tab.

## Not included

- Its own entry in recent apps, a WebAPK, or anything on iOS.
- Push notifications, CSS `@media (display-mode)` rules, splash screens, `theme_color`, and `display: fullscreen` (treated as standalone).
- Sites without a web app manifest.
- A screen to manage installed sites. Removing the icon from the home screen is enough.

## What the site itself sees

- **Its own Install button.** On a page with a manifest that is not installed yet, the app sends the
  `beforeinstallprompt` event. `prompt()` opens the same Android confirmation as the address-bar
  button, and only after a tap on the page. If the user accepts, `userChoice` resolves to accepted and
  `appinstalled` fires; Android reports nothing on refusal.
- **Running as an app.** In app view `matchMedia('(display-mode: standalone)')` is true, from the
  start of each page load, and `false` again once app view ends.
- **Orientation.** A manifest `orientation` of portrait or landscape is held while in app view and
  released on leaving it. Fullscreen video still rotates. Android may ignore the lock on tablets.

## Approaches

| Option | Trade-off |
|---|---|
| A. Shortcut to a normal tab | Smallest, but not app-like |
| **B. App view in the existing activity (chosen)** | App-like, every limit still applies; shares one entry in recent apps |
| C. Separate activity | Own recents entry, but a second browser state could clash over history and limits |

## How it behaves

**Install button.** An icon in the address bar, shown when all of these hold: Android 8+, the
launcher supports pinning, the page is https, and it links a web app manifest. Tapping it reads the
manifest, then opens Android's own "Add to home screen" confirmation. If the manifest can't be read,
the page title and a letter tile are used. A manifest whose `display` is `browser` is refused with a
short message. Android does not report a refusal, so the app never says "Installed".

**Opening from the icon.**
- If app view is still on for this site, just bring the app forward. Nothing reloads, so a login
  half-way through another page is not lost.
- Otherwise, reuse the site's tab if its page is in the site's scope. A page that started as an
  ordinary tab is loaded again, because sites often ask only once whether they run as an app.
- Otherwise open the start page in a new tab, which becomes the site's tab.
- Switch to the Browser screen and enter app view.

**App view.**
- It holds only while the active tab belongs to this site and is not the home page. As soon as that
  stops being true (blocked page, download-only tab, new tab, external link), app view ends and the
  bars return, so nobody is left on a screen with no controls.
- With the bottom bar gone, app view adds the phone's bottom safe-area space itself.
- The address bar, bottom bar and time-left chip are hidden. The status bar stays.
- The time-limit and schedule walls, blocked-page notice, adult warning and all prompts still show.
- On a page outside the site's scope (a login or payment page), the address bar appears until the
  user is back in scope. Typing a different address ends app view.
- Back goes back in the page. On the first page it ends app view and leaves to the phone's home
  screen. The tab stays.
- Links that open a new window open a normal tab and end app view.
- App view is never saved: starting SquareBrowser normally shows the normal browser.

## Parts

1. **`utils/siteApp.js`** (pure functions, `npm run check:siteapp`): validate the manifest, resolve
   `start_url`, `scope` and icons, make the site's id, test "is this URL in scope", build and parse
   the launch link.
2. **`screens/siteAppScript.js`**: on page load, report only the address of the page's
   `<link rel="manifest">`; it is forgotten on the next navigation. Works with both engines. No
   extra request is made until the user taps install.
3. **Native, in `modules/square-webview`**: `canPinShortcut()`, reading the manifest (on tap, with
   a size limit) and `pinShortcut(id, label, iconUrl, link)`.
4. **`context/BrowserContext.js`**: stored list `@squarebrowser_site_apps`
   (`id, name, startUrl, scope`), a `siteApp` id on the tab (saved with it), and `appViewId` (not
   saved).
5. **`App.js`**: `UrlHandler` recognises the launch link, handles the first link only once per app
   start, and waits until saved tabs, the installed-site list and the blocking settings have loaded.
   The bottom bar hides in app view.
6. **`screens/BrowserScreen.js`, `components/AddressBar.js`**: hide the bar and its spacing, change
   Back, add the button.
7. Strings in all five languages.
8. `CLAUDE.md`: the new storage key, app view, and the exception to the favicon rule.

**Launch link.** The shortcut sends an intent aimed only at SquareBrowser, with
`squarebrowser-app://open?id=…&url=…`. Another app could send the same thing, so app view is entered
only when the id is in the stored list and matches the URL. Otherwise the URL opens as an ordinary
link, and all blocking rules apply to it.

**Untrusted manifests.** Any page can post anything. The start page and scope must be on the page's
own origin, the name is cut to a short length, and the icon must be https and under a size limit.

## My calls (change any)

- **Icon:** download the site's real icon only when the user taps install. This bends the "never
  fetch favicons" rule, but the request goes to the site's own chosen address. If it fails, draw
  a letter tile. Inside the app, letter tiles stay.
- **Time-left chip** is hidden in app view. The limit itself still applies.
- **Only sites with a manifest** get the button. Other sites cannot be installed.

## To confirm on a phone

Check the first item before building the rest.

- Tapping SquareBrowser's own icon while app view is in the background: **checked on an API 36
  emulator**. The app receives the launcher's intent, whether the task was started by the icon or by
  a link, so app view can end and no "show bars" button is needed.
- Back on the first page returns to the home screen.
- A saved-tab load does not overwrite the tab opened by the icon on a cold start. The current
  link handler waits a fixed 100 ms, so ordinary links may have the same race today (not tested).

## Testing

`npm run check:siteapp` and `check:i18n`, then `npx expo prebuild --clean` and a phone test:
install (address bar and the site's own button), cold and warm launch, orientation, a Cloudflare
site and OLX (the new page script is visible to them), out-of-scope page, Back, time-limit wall, blocked site, both engines.

## Separate follow-up

Requests made by service workers may skip the ad and adult filters. This affects normal browsing
too and is not part of this change.
