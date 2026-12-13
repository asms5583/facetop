# FB Clean 5 Side 5.24 (versionCode 26)

Installs over 5.23 in place: same package, same signing key (now committed with the project),
settings and login stay.

5.24 adds one thing: coming back to the app lands on the post you were reading instead of the top of
the feed. Nothing else was touched - hiding, the reel bar, the reel fit, the zoom and the download
path are exactly as they were in 5.23.

## 1. Position memory and restore

Cause: the app already kept the page URL and the WebView history, but not the place in the feed.
When the page's process was killed (memory pressure) or Android recreated the activity, the feed
came back at the top, so whatever was being read was lost - which is what a return from WhatsApp
looks like.

How it works now:

- `clean.js` watches scrolling (capturing, because the feed scrolls inside a container as well as the
  window). Every 200 ms at most, it finds the topmost `[role="article"]` on screen, takes its
  permalink id (`/posts/…`, `/reel/…`, `/videos/…`, or `?v=…`) and the offset of the post inside the
  viewport, and pushes both to native over the existing bridge (`FBC.anchor`).
- `MainActivity` stores that pair in SharedPreferences (`aKey`, `aOff`).
- After a renderer rebuild (`onRenderProcessGone`) or an activity recreation, `onPageFinished` calls
  `window.__fbcRestore(key, off)`: it polls for up to 15 s for a post with that permalink id,
  `scrollIntoView`s it, then re-asserts the offset at about 0.5, 1.5 and 3 s, because Facebook
  re-lays-out after the first scroll.
- Any touch, wheel or key stops the re-asserting immediately - from then on the reader is driving.
- If the post never appears, the page goes back to the top and the report line says so. It never
  fights the page.

## 2. Dark window background

`AppTheme` (in `res/values/styles.xml`) sets `windowBackground` and `colorBackground` to `#18191A`,
the manifest uses it, and the WebView and its frame get the same colour. A reload or a rebuilt page
is no longer a white flash.

## 3. Sharing out cannot crash the app

`shouldOverrideUrlLoading` used to call `startActivity` directly, so a link with no handler (a
`whatsapp://` or `fb://` scheme, or an `intent://` URL) threw and took the app down. Now everything
goes through `openExternal`, which parses `intent://` URLs, honours their `browser_fallback_url`,
and catches every failure with a short toast.

## 4. Report line

Two new fields at the front of the 📋 report: `back=` (`normal` | `activity` | `renderer`) and
`restore=` (`na` | `pending` | `ok` | `moved` | `miss` | `none`). A report that came back to the
wrong place now says why.

## 5. Signing key is in the project

`keystore/debug.keystore` (alias `androiddebugkey`, SHA-256
`d944bbd95caa2f9f7e7c3c6d1eb8b7daaa5e75aa2f6b1d43a2b4fd760853cfc6`) is committed and
`app/build.gradle.kts` signs every build with it, so a fresh machine or a CI runner can no longer
produce an APK signed with a different key (which would not install over the previous version).

## Tested

- `assembleDebug` clean at versionCode 26 / versionName 5.24, signed with the committed key.
- 10 JVM unit tests on the video selection rules still pass.
- 11 checks of the new position-memory block against a fake DOM in Node (`tools/restore-harness.js`):
  permalink keys for posts, reels and `?v=` links; restore lands on the post and reports `ok`;
  restore finishes in about 3.5 s; touch listeners are removed; a missing post reports `miss` and
  returns to the top; a touch stops the re-asserting.
- Packaged `clean.js` and `harvest.js` byte-identical to source.

## Not tested

- Nothing on a real phone: whether Facebook's feed keeps a stable permalink in the article element on
  his account, whether the offset survives Facebook's own re-layout, and how the restore feels after
  a real share-to-WhatsApp return.
- The dark window colour and the intent fix are only verified by build and code inspection here.
