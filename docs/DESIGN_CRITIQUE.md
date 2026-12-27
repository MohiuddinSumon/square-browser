# Design critique, December 2026

Method: design review only, with Impeccable (its detector does not cover native apps). Screens were reviewed and re-checked in the web build at 393 and 320 px, light and dark, with English, Bengali, Russian and German text. Not checked on a phone.

P0 = breaks a promise or loses data, P1 = blocks or misleads, P2 = friction, P3 = polish. Everything listed is fixed.

| Screen | Problem | Now |
|---|---|---|
| All | P0: values over 2 MB can't be read back on Android, so a long history could be overwritten | History is stored in chunks and never overwritten after a failed read |
| All | P1: accent, warning and secondary text failed 4.5:1 contrast | New palette, checked by `npm run check:theme` |
| All | P1: a crash in one screen closed the app | Error screen with Try Again |
| Home | P0: site icons came from google.com, which sent it every bookmarked and most-visited domain | Letter tiles drawn on the phone |
| Home | P1: a bookmark with a malformed address crashed the app | Falls back to the plain text |
| Home | P2: four equal statistics and a tinted quote card hid the daily limit | Time used, time left and top sites come first |
| Address bar | P2: bookmarks were saved with the address as title; Go repeated the keyboard key | Page title saved; Go became Reload |
| Bottom bar | P1: 28dp targets, no labels, no Forward | Five labelled 48dp buttons |
| Settings | P1: limits buried in a mixed list; only the switch itself could be tapped | Limits first, eight groups, whole row taps |
| Accountability | P2: small time and day buttons | 40dp or larger, wraps at 320 px |
| History | P1: each day drew all of its rows at once | Only visible rows are drawn; Today and Yesterday headings |
| Bookmarks | P2: a search with no match said "No bookmarks yet" | Its own message |
| Products | P3: its own card style | Shared list rows |
| Tab switcher | P2: only the domain was shown, two dark layers on top of each other | Page title and domain, one layer |
| Limit reached | P1: the extension button was the loudest thing, at 2.2:1 contrast | Quiet, readable button |
| Exit prompt | P2: Back did not close it | Back closes it |
| Bottom URL bar | P1: covered the end of every page | Pages end above it |
