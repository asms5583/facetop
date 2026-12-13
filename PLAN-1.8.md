# What goes into the next build, and why

**Priority changed 12 Dec:** he said the most important thing to review is «طريقة العرض والتصفح» -
how the page is drawn and how moving through it feels - not the buttons alone. Section 0 is that
review, and it comes first.

## 0. طريقة العرض والتصفح - how the page is drawn, and why it feels heavy

Measured against Faceboost's tree (see `FACEBOOST-STUDY.md`), and against our own code, not against
how it feels. Every claim has a file and a line.

### What is actually different

1. **We arrive late on every page.** `clean.js` is evaluated in `onPageFinished`
   (`MainActivity.kt:322`), i.e. after Facebook's own scripts have run. Everything we do therefore
   has to win a race we have already lost: the visibility spoof that stops the feed refreshing is
   installed after Facebook may have read `document.hidden`; the page zoom (`de.style.zoom`) is
   applied up to 800 ms after first paint, so the page paints at 100% and then jumps to his zoom
   setting - a visible reflow on every load; the strip and the caption lift land on their second or
   third tick rather than with the first frame. Faceboost installs its timing-sensitive scripts with
   `addDocumentStartJavaScript`, scoped to Facebook's origins, before the page's own scripts.
2. **A whole-document query every half second while the feed churns.** `scan()` runs
   `document.querySelectorAll('[role="article"]')` over the entire document (`clean.js:30`, `:104`),
   and a `MutationObserver` on `document.documentElement` with `childList + subtree`
   (`clean.js:103`) schedules it 500 ms after any change. Facebook mutates constantly while scrolling
   (lazy images, counters, video progress), so this query runs over and over during exactly the
   gesture he judges the app by.
3. **The 800 ms tick forces layouts.** `barTick` rewrites Facebook's own player group and then
   measures and corrects it on every tick (`clean.js:483-513`), and `fitReels` can re-apply zoom up to
   three times (`clean.js:205-213`). Each write followed by a `getBoundingClientRect` is a forced
   layout, several per tick, on the main thread, while a video plays.
4. **No prefetch and no fast start.** Faceboost asks for a feed's next posts while its loading row is
   still screens below (`feed_prefetch.js`), and can open straight on Feeds instead of the default
   route (`open_feeds.js`). We do neither: the next page loads when Facebook decides, and every launch
   goes through the default route.
5. **Two cheap wins we simply never set.** Our WebView leaves `allowFileAccess`, `safeBrowsingEnabled`
   and geolocation at whatever the OS defaults to; Faceboost pins them explicitly
   (`WebViewHardening.kt`). No visible effect, but a security default that can move under us.

### What to do, in order, and what he will notice

**A. Document-start for the three things that must not be late** - page zoom, the visibility/noreload
spoof, and the strip's creation with its first placement. He will notice: no re-zoom flash when a page
opens, the feed not jumping to the top when he comes back, and the strip in place on the first frame
instead of appearing a moment later. Cost: `androidx.webkit` becomes our first runtime dependency,
`DOCUMENT_START_SCRIPT` needs Chrome 87+ (minSdk 29 clears that, and the fallback keeps the old path
for older WebViews), and every page rule's timing changes, so the whole harness suite runs again and
it ships behind a config flag he can turn off. Risk: **medium** - this is the one item that can change
how 1.7 behaves today, which is why it goes alone, after the strip fix, with its own phone test.

**B. Stop the tick and the observer from doing work that changes nothing** - the strip fix's own
rules (`LESSONS.md` §11): guard every write on the stored value, drop the correction pass when the
first write lands, cap the fit at one apply, and scope `scan()` to the subtrees the mutation actually
touched instead of the whole document. He will notice: smoother scrolling in the feed and a reel that
does not stutter while it plays. Cost: small, all inside `clean.js`, and the existing harnesses cover
the placement rules. Risk: **low**.

**C. Ask Facebook for the next page earlier** (the `feed_prefetch` idea, our own implementation): when
the loading row is two or three screens below the viewport, scroll it into view by a pixel and back,
which is what makes Facebook fetch. He will notice: the feed not stalling at the bottom. Cost: one
small function plus a harness case; it depends on Facebook's own layout, so it needs his phone to
confirm. Risk: **low-medium** - a wrong trigger could cause double loads or a scroll jump.

**D. Start where he actually reads.** If he opens the app to the feed, skip the default route the way
`open_feeds.js` does. He will notice: one less redirect before the feed paints. Cost: small; it must
not break the restore-by-anchor path, which assumes the feed is where he lands. Risk: **medium**, and
only worth it if A and B are not enough on their own.

**E. Pin the WebView settings** (file access off, safe browsing on, geolocation off). He will notice
nothing; it removes a silent widening. Risk: **very low**.

### What this means for the next build

The strip fix is A's natural companion but must not wait for it: A changes when our code runs, the
strip fix changes what it writes, and mixing them makes a regression impossible to attribute. So the
next build is the strip fix plus B and E (all low risk, all inside our own write path), and A gets its
own build with the full suite and a phone check. C and D come after A, because both depend on knowing
exactly when our code is running.


**Status: item 1 shipped in 1.7 vc41 (9 Dec).** The intent, the play action and the manifest queries are in; what remains unverified is the phone side (whether the gallery opens the right item, and how the action looks in the collapsed shade).

## 0b. الشكل والإحساس - look and feel close to the official app, with our features intact

He asked (12 Dec): «وتنظيم الايقونات والكتابه دى بتخلى التجربة سلسة وقريبه من الرسمى مع كل المزايا
بتاعتنا» - the icon and type organisation should make the app feel smooth and close to the official
one, with all of our features still there. Not a strange-looking app.

### What makes Faceboost's page layer feel official (measured from its `res/raw`)

- **Material's own icon paths, not drawings.** `reel_controls.js` holds Material's 24x24 path data
  (`full`, `vol`, `mute`) and renders each `<svg width="26" height="26" viewBox="0 0 24 24">` filled
  white. So its glyphs are the same shapes Facebook and Android use, at the same 26 px we already
  use - the difference is the path, not the size.
- **One bar, not a stack of circles.** Its reel bar is a full-width row pinned to the bottom, with
  40x40 round buttons, `gap: 18px` between icon groups, a 3 px seek track with a 12 px thumb
  (`margin: 12px 0 6px`), and it *replaces* Facebook's own time row (it fades that row out) instead of
  adding a second one.
- **It moves.** `showBar` slides it up and fades it in over 260 ms, and only then removes it from the
  layout; nothing in it appears or disappears instantly.
- **In-app surfaces are Material 3 defaults, used consistently:** 48 dp `IconButton`s, 18 sp titles,
  17 sp list titles, 13 sp secondary text, 24 dp dialog corners, one accent colour, and **no emoji
  anywhere** in the UI.

### What in FaceTop reads as not-official today (with our own numbers)

- **The three strip icons are hand-drawn strokes.** `clean.js` `SVG`: the speaker is a rect plus a
  triangle, the fullscreen button is four corner brackets drawn with `stroke-width="2"`, the play
  button is a filled triangle. At 26 px next to each other that is two visual weights in one row -
  the exact complaint he made about 1.7 ("الأزرار شكلها وحش").
- **The strip's geometry reads as three loose circles.** 56 px buttons with `gap: 2px`, `padding:
  4px`, a 1 px `rgba(255,255,255,.14)` border, `rgba(0,0,0,.74)` fill, `radius 33`, total `66x182`
  (`clean.js:402-416`, `mkBtn` at `:371-377`). And it has no transition: it pops in and out.
- **The menu button is a text glyph and its menu is emoji.** A `TextView` showing `"⋯"` at 22 sp in a
  44 dp oval (`MainActivity.kt:232-244`), opening a stock `AlertDialog` whose items are
  `⬇ فيديو`, `⚙ الإعدادات`, `⟳ تحديث`, `📋 تقرير`.
- **The settings screen is English in an Arabic app**: "Settings", "Hide sponsored posts", "Zoom out
  page (100 = no zoom)", "Cancel"/"Save", a flat list of 16 sp checkboxes with 40/20 padding and no
  grouping or icons (`MainActivity.kt:480-540`).
- **The error panel is a bare `LinearLayout`** with default text sizes and no hierarchy
  (`MainActivity.kt:451`).
- **No typeface is ever set**, so injected elements fall back to `sans-serif` while Facebook's page
  uses its own stack.

### The changes, with values

1. **Icons: swap the three hand-drawn paths for Material's filled 24x24 paths** (fullscreen corners,
   `volume_up`, `volume_off`, `play_arrow`, `pause`), rendered 26x26 inside the existing 56 px button.
   Same size, same positions, same order - only the path data changes, so the three glyphs share one
   weight and match the app around them.
2. **Strip geometry:** `gap 2 -> 6`, `padding 4 -> 5`, height `182 -> 190` (`3*56 + 2*6 + 2*5`),
   width stays `66`, `radius 33 -> 36`, border `rgba(255,255,255,.14) -> .10`, fill
   `rgba(0,0,0,.74) -> .66`, and a 180 ms `opacity 0->1` plus `translateY(8px)->0` on show/hide. A
   pressed state scales the button to 0.96 for 90 ms instead of only changing the background. `ROW_H`
   becomes 190 and the placement math follows it; every value still divided by the page zoom at write
   time (`LESSONS.md` §8, §11).
3. **Menu button:** 44 dp -> 48 dp (Material's minimum touch target), a Material `more_vert` 24 px
   path in white instead of the `"⋯"` character, fill `#242526` at 92%, elevation 6 dp. Its menu items
   become Arabic labels with 24 px Material icons at 16 sp, 48 dp row height, no emoji.
4. **Settings:** Arabic labels that match the menu's words, an 18 sp semibold title, rows at 16 sp with
   13 sp secondary text and 12 dp vertical padding, grouped into المحتوى / العرض / النص / أخرى, 24 dp
   dialog corners, slider value on the right at 13 sp, buttons «إلغاء» / «حفظ» at 48 dp.
5. **Error panel:** 18 sp title «مش قادر أوصل لفيسبوك», 14 sp body, one 48 dp filled button «حاول تاني»,
   16 dp padding, 24 dp corners, surface `#18191A` with text `#E4E6EB` (Facebook's own dark pair).
6. **Type scale for anything we draw into the page:** 13 / 15 / 17 / 20 px at 100% text zoom, each
   multiplied by his text-zoom setting and divided by the page zoom when written.

### Guardrails

- The strip keeps its three buttons, in the same order, doing the same three things; the download
  pipeline and the restore-by-anchor path are not touched by any of this.
- Item 2 changes `ROW_H`, which the placement rule and the harness read: it ships with the strip fix
  in the same build, and `bar-zoom-harness` gets the new constant so a wrong height fails there rather
  than on his phone.
- Items 3-5 are Kotlin only: no page risk, and they cannot affect the page's own rendering.
- Nothing here adds a permission, a library or a setting.

### The four features that must not move (his fixed condition, 12 Dec)

He said it plainly: «تنزيل وحجب اعلانات وغيره» - those features stay working exactly as they are.
Each one is checked after every item above, by name, not by assumption:

| Feature | What it touches in these items | How it is checked |
|---|---|---|
| Download with qualities, and the optional compression | the menu's «⬇ فيديو» entry (item 3) | the menu keeps the same four actions in the same order; `Pick`/`Fetcher`/`DownloadService` are not edited; the 8 harnesses plus the download path's own unit tests run unchanged |
| Ad and suggestion blocking | the settings toggles (item 4) and the page layer (items 1, 2, 6) | the settings rows are built from one list of keys and saved from the same list, so a regroup cannot write the wrong key (new unit test for that mapping); `Block.kt` and `scan()` are untouched by the visual items |
| Restore of his place | nothing directly, but item 2's height and item 3's menu sit in the same tick/menu paths | `restore-harness` (21 cases) and the anchor push path are unchanged; the strip's own writes are guarded so a steady tick still writes nothing |
| The notification that opens the file | nothing; it lives in `DownloadService` and the manifest | untouched files, plus `aapt` check of the four permissions before packaging |

Three specific guards the visual items need, because they touch live code paths:

1. **The strip's fade must not break the "a steady tick writes nothing" rule.** The transition is
   written once when visibility changes, guarded on the stored state, never per tick; the existing
   `bar-zoom-harness` case that counts writes on an unchanged tick must stay at zero.
2. **The menu's index-to-action mapping must not drift.** Today it is `when (i) { 0 -> pickVideo();
   1 -> showSettings(); 2 -> web.reload(); else -> copyReport() }` on an array literal. Changing the
   labels or adding icons must keep that order, and the mapping moves into a small named function
   with a unit test, so a reorder fails a test instead of opening the wrong screen.
3. **The settings save path must be driven by the same list that builds the rows.** A grouped layout
   that builds checkboxes in one order and saves them in another is exactly how a "hide ads" toggle
   ends up writing the "hide reels" key. One list of `(key, label, default)`, rows and save both read
   it, unit-tested.

If any of the six items cannot be done without moving one of those four features, it is dropped from
the build and written down here instead.

### What he will actually notice

The three buttons look like the app's own icons instead of three different drawings; the strip reads
as one bar, breathes in and out instead of popping, and the buttons answer a press; the settings screen
is in his language with a hierarchy instead of a wall of English checkboxes; and the menu behind the
corner button stops being emoji.

## 1. Notification with a quick open, and play for video

**He asked (8 Dec):** «الستارة فى الاشعارات لما انزل فيديو او صورة اعمل فتح سريع منها لسهولة الوصل او تشغيل
مباشر لو متاح» - when a video or picture finishes downloading, the notification in the shade should
have a quick open, and play it straight from there if the phone allows.

**What already exists:** a download is written into the gallery through MediaStore -
`Movies/FBClean` for video, `Pictures/FBClean` for pictures - and the insert returns the content URI
of the new file. The result notification is a plain platform `Notification.Builder`, and
`POST_NOTIFICATIONS` is already declared. So nothing new has to be created to reach the file: the
URI the download already has is the thing another app can open.

**The change:**
- Tapping the notification opens the file: `contentIntent` = `ACTION_VIEW` on that MediaStore URI with
  the file's own mime type.
- One action button on the same notification, «تشغيل» for a video only, doing the same thing
  explicitly, because on Android 14 the collapsed shade hides action buttons until it is pulled down.
- A picture gets the open intent and no play button: there is nothing to play.
- If the save failed and there is no URI, the notification stays exactly as it is today.
- No new permission, no FileProvider, no change to the page layer, the player or the download path.

**What has to be true before it ships:**
- A pure helper decides the mime from the file name and whether the play action is offered (video
  only). That is unit-tested here.
- The intent wiring is compile-verified only. Whether the gallery opens the right item, whether the
  chooser appears for a video, and how the button looks in the collapsed shade are phone facts.

**Risk it has to survive, from PROBLEMS.md and LESSONS.md:** it must not add a write to the page and
must not touch the notification that reports a refusal or a failed compression. A download that
failed keeps its current notification, unchanged.

## 2. Open question for him, not for me to guess

A profile video now sits at Facebook's own size (144 px square picture with the rail beside it) and
stays there. If he wants it bigger, that is a separate change with its own rule and its own phone
check, not a tweak to the reel fit.

## 3. Compared against the other assistant's black-screen list (9 Dec)

Main passed on five techniques from the other assistant's diagnosis of the black screen on return.
All five are already in 1.7 vc41, and three of them are in a stronger form than the list describes.
Where each one lives:

- **Save the URL, rebuild the WebView when the renderer dies.** `onRenderProcessGone` returns true so
  the app stays up, and `rebuildWeb(url)` builds a fresh WebView and reloads the last page. If he is
  in another app at that moment the reload waits for `onResume` (`pendingRebuildUrl`) instead of
  loading a feed nobody is looking at. Beyond the URL we keep the top three posts (link, text
  fingerprint, px offset, pushed by clean.js into `FBC.anchors`) and put him back on the post he was
  reading. The report line carries `back=renderer` and `restore=ok|moved|miss|none`.
- **Pause the WebView on stop.** `onPause` -> `web.onPause()`, `onResume` -> `web.onResume()`.
- **Renderer priority.** `setRendererPriorityPolicy(RENDERER_PRIORITY_IMPORTANT, false)` in `buildWeb`.
- **WebView visibility script.** clean.js stops `visibilitychange`, `webkitvisibilitychange`, `freeze`
  and `resume` before any page handler sees them, and pins `document.hidden` /
  `visibilityState` to visible, keeping the real getters for our own diagnostics (`__fbcVis`).
- **Downloads through MediaStore with a pending state.** `save()` inserts with `IS_PENDING=1`, writes,
  sets `IS_PENDING=0`, and deletes the row if the write throws.

Nothing from their list is missing. The comparison did surface three failure modes we do not handle.
They are ours, not theirs, and they are not the failure he reported (the feed jumping to the top,
which is fixed and covered by the restore harness).

### 3a. Renderer death during a fullscreen video leaves a dead overlay

`rebuildWeb` removes and destroys the old WebView but never calls `exitFullscreen()`. If the page's
process dies while a video is in fullscreen, `customView` is still attached to the decorView above the
new WebView, the system UI stays hidden, the orientation stays locked and `KEEP_SCREEN_ON` stays on:
he would see a frozen video with the new page behind it, and only Back gets out. The fix is small:
exit fullscreen at the top of `rebuildWeb` (guard `customView`). Confirming it needs a phone, but the
ordering can be unit-tested once the exit is a plain function.

### 3b. We freeze a page he can still see in split screen

The pause happens in `onPause`, which also fires when the app is only partly visible (multi-window,
floating window). There `web.onPause()` stops JS timers and playback while the page is on screen.
Android 7+ has `onStop` for "actually obscured", which is the signal we want: move the timer pause to
`onStop`, keep `bgAt` and the cookie flush in `onPause`. Two lines, but it changes the background
behaviour he approved, so it is planned, not patched in tonight.

### 3c. A killed process mid-write can leave an invisible pending row

If the service is killed between `IS_PENDING=1` and `IS_PENDING=0`, the row stays in `Movies/FBClean`
or `Pictures/FBClean`: hidden from the gallery, still taking space. Their approach has the same hole.
A sweep at service start (delete our own pending rows in those two folders, older than an hour)
closes it; only the query is testable here.
