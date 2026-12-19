# FaceTop 1.12.1 (vc78)

His decisions of 19 December, after the review: nothing floats over the feed, no zoom gesture at all,
and the settings he already has stay exactly as they are.

## 1. The corner button exists only while a video he opened is on screen

«الأزرار العايمة ... مفيش أي حاجة عايمة فوق الفيد، ولا فوق الصور، ولا فوق النص».

- `clean.js` tells the app whether a player of his is on screen (`playerSet` -> `FBC.player`), written
  only when the answer changes: once when the strip appears, once when it goes.
- The button starts hidden (`View.GONE`) and only a true from the page shows it.
- **Back on the feed opens the same menu**, with «خروج من التطبيق» added, instead of the old
  press-back-twice-to-exit. That is the safety net as well as the replacement: if the button ever
  fails to appear, settings, reload, the report and the collector are still one press away.

## 2. List pages are not players

Claude's note on `/watch` was right, and the same hole existed on `/videos` and on reel cards:

- `fbcSingleVideo()`: a video page counts as a player only with an id in the URL -
  `/videos/<digits>`, `/video.php?v=<digits>`, `/watch/?v=<digits>`.
- `/watch` and `/videos` without an id are lists: a big video on one is a card, so `barGate=list` and
  no strip.
- `/reels` plays one reel at a time full screen, so the strip stays there - but only on a picture that
  takes at least 80% of the width and 45% of the height, not on a card in the list.

## 3. No zoom gesture

- `setSupportZoom(false)` and `builtInZoomControls = false`: finger zoom and double-tap zoom are both
  gone at the WebView, which is what he asked for in the end («مش عاوزه خالص», «الغى الاتنين»).
- The settings sliders are untouched and still work: page zoom still lays the page out narrower and
  text zoom still changes the font. **His values are not reset** - pz 75, text 188, rtext stay as they
  were. There is no `look1120` in this build.
- `touch-action` stays `manipulation`.
- `FbWebView`'s double-tap guard stays as well: with zoom off it has nothing to do, and if the gesture
  is ever turned back on the double tap is already a double tap.

## Checks

Harnesses: `bar-zoom` **59/59** (six new cases: `/watch` list, `/watch/?v=`, `/videos` list, the reels
player, a reel card, and the old ones unchanged), `auto-refresh` 12/12, `composer` 10/10,
`document-start` 14/14, `center-row` 33/33, `collect` 25/25, `fit-oscillation` 19/19, `fit-valve`
13/13, `reel-height-tick` 18/18, `reel-size` 13/13, `scan` ALL PASSED, `video-path-caption` 24/24,
`visibility` 14/14. `restore`: 28 passed, 0 failed, still does not reach its own exit. Unit tests 111,
0 failures.

## Not verified on a device

- That the corner button really appears with a video and disappears with it. `FBC.player` is called
  from the tick on the page side; if it never fires, the button stays hidden and Back still opens the
  menu - so the failure mode is a missing button, not a missing menu.
- That pinch is gone everywhere, including inside Facebook's own photo viewer (which has its own zoom
  of its own making, not the WebView's).
- Back opening a menu on the feed is new: it has not been lived through.
