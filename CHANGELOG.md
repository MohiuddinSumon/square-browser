# Changelog

All notable changes to SquareBrowser will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed
- With Ad Blocker on, buttons and links that open a new window work again when you tap them: app links such as WhatsApp ask to open the app, and pages of the same site open in a new tab. Popups to other websites stay blocked.

### Added
- Photo and video uploads can use the camera directly: "Take a photo" buttons open it, and other photo uploads offer it next to the file picker.
- Websites can ask for the camera, microphone and location (video calls, ID checks, maps). SquareBrowser asks you first, for each site; before, every request was refused without a word.
- Native ad, pop-under and tracker blocking with a bundled offline domain list.
- Background audio playback with a media notification.
- Fullscreen video with landscape rotation and a rotate button.
- Open-in-app prompt for external app links.
- Refreshed interface with a dark-mode status bar and slimmer navigation bar.
- Back gesture closes Settings.
- Smoother tab switcher animation.
- Language setting with Russian, Polish and German (English stays the default).
- One shared screen header, so every page has the same spacing and design.
- Pull to refresh on Android (can be turned off in Settings).
- Close All button in the tab switcher.
- SquareBrowser's own web engine on Android, now the default: its built-in scripts (ad blocking, background playback) reliably run before the page's own scripts, link and popup decisions are made instantly, file uploads, downloads to the Downloads folder, and recovery when a page's renderer crashes. Settings > Classic Web Engine switches back if a site misbehaves.
- `release.bat` collects each build in `release/v<version>-<code>/`.
- Search engine choice: Google, DuckDuckGo, Bing or Brave Search.
- Dark Web Pages: shows bright websites in dark colors.
- Text Size setting for web pages (Android).
- Downloads that a page creates itself (generated PDFs, tickets, exports) are now saved to Downloads; downloads also work on Android 8 and 9.
- Bengali (বাংলা) translation.
- Schedules: pause browsing at set times (study, sleep, prayer).
- Commitment lock: weakening your limits waits 24 hours or needs a PIN a friend keeps.
- Block list for sites you want to avoid, an optional adult-site filter, and forced SafeSearch.
- Export history (CSV or web page) and bookmarks; import bookmarks from any browser.
- Weekly summary you can send to an accountability partner (no servers involved).

- Forward button in the bottom bar, and Share and Rate rows in Settings.
- Popups (blocked site, leave the app, open in app, PIN, time limit and others) follow the website's design, with green for the safe choice and red for the risky one.
- New defaults for anyone who hasn't chosen otherwise: address bar at the bottom and hidden while scrolling, Block Adult Sites and SafeSearch on, and Strict Mode preselected when a daily limit is turned on. People who already use the commitment lock keep their filters as they were.
- Fixed the "Site Blocked" popup sometimes needing two taps to close: it was shown twice.
- With the address bar at the bottom and auto-hide on, the bar no longer covers the end of a page.
- Block Adult Sites now covers about 950,000 sites (bundled, works offline) and also removes adult images and frames inside other pages.
- Pages that are on no list but look adult are covered with a warning: go back, continue anyway, or mark the site as not adult. Sites marked this way are listed under Accountability > Allowed Sites. The check runs on the phone and reads English, Bengali, Russian, Polish and German.
- Home shows time used today, what is left of the limit and the sites that took the most time.

### Changed
- The quote on Home has its own card.
- The app opens faster: tabs no longer wait for the whole history to load, and settings are read in one go.
- Pages reporting their loading state no longer re-render every open tab.
- New look for every screen, with readable contrast in light and dark mode and labels for screen readers.
- Settings are grouped, with limits first.
- Site icons are drawn on the phone. They used to be fetched from google.com, which revealed bookmarked and most-visited domains.
- Moved project documentation into the `docs/` directory.

### Fixed
- Picking a tab, adding one or using the link menu no longer needs a second tap right after the sheet opens.
- Shortcuts on Home open with one tap while the keyboard is showing.
- A late report from a page could be saved to the wrong tab after another tab was closed.
- Long histories no longer risk being lost: history is saved in parts that Android can always read back.
- The daily limit resets at midnight on the phone's clock (it used UTC), and extra minutes survive a restart.
- A bookmark or history entry with a malformed address no longer crashes the home screen.
- The bottom URL bar no longer covers the end of a page.
- Bookmarks keep the page's title.
- Resolved bottom navigation overflow.
- Fixed the new tab bottom overlay issue.
- Fixed login errors on sites with strict bot protection (such as OLX) when Enhanced Compatibility is on.
- Fixed pages that could no longer scroll after a full-screen pop-up ad was blocked.
- Fixed the Products page layout and headers sitting under the status bar or camera on History, Bookmarks and Products.
- WhatsApp, Play Store and other app buttons on websites now open their apps (they silently did nothing on Android 11+).
- Tabs from the last session now load only when you open them, so a video or music in a background tab no longer starts playing by itself when the app reopens.
- A downloaded file is no longer downloaded again when the app reopens.
- When Android frees memory while the app is in the background, hidden tabs no longer all reload at once (and can't start playing); each reloads when you open it.
- The tab switcher opens scrolled to the current tab and shows it more clearly.

### Planned
- iOS support
- Enhanced ad blocking
- Reading mode

## [1.0.2] - 2025-01-XX

### Added
- Time limit feature.

### Changed
- Website landing page and marketing assets.

## [1.0.0] - 2025-01-XX

### Added
- Initial release of SquareBrowser
- Privacy-focused mobile browser with permanent history tracking
- Local-only data storage (no external servers)
- Tab management with multiple tabs support
- Bookmarks functionality
- Usage statistics tracking
- Dark mode support
- Desktop mode toggle
- Basic ad blocking
- Settings screen with theme and exit confirmation options
- Privacy Policy and Terms of Service screens
- Android support

### Features
- **Privacy**: All data stored locally on device
- **Accountability**: Permanent browsing history (cannot be deleted)
- **No Tracking**: No analytics, telemetry, or data collection
- **Open Source**: Full source code available

[Unreleased]: https://github.com/MohiuddinSumon/square-browser/compare/v1.0.2...HEAD
[1.0.2]: https://github.com/MohiuddinSumon/square-browser/releases/tag/v1.0.2
[1.0.0]: https://github.com/MohiuddinSumon/square-browser/releases/tag/v1.0.0
