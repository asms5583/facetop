# FaceTop 1.8 (versionCode 42) — 12 December 2026

One build, four things: the control strip he reported, and the four rules taken from reading
Faceboost's tree. Nothing from Faceboost's code is in here (it is GPL-3.0); the ideas are ours.

## 1. The control strip: where it appears, and why it stopped shaking

His report: «الازرار مكانهم غلط، بيظهروا في الفيد الرئيسي، ويختفوا جوه صفحة الفيديو، وبيفضلوا يكبروا
ويصغروا أكتر من مرة لحد ما يستقروا».

Four causes, all in `clean.js`, and what changed:

- **The gate asked the URL, not the video.** The strip only existed when `isReel()` was true: the
  `/reel` path, or a guess built from the picture's width, its aspect ratio and a fixed ancestor.
  That guess said yes to a full-width portrait post in the feed and no to a landscape video on a
  video page. Now `barTarget()` asks the video: a feed post is a video inside `[role="feed"]` (or
  `[role="article"]` when there is no feed element) that is not in a fixed overlay and not on a reel
  path; a video he opened is none of those. Small players count - his 144 px profile video was the
  case that broke the old rule, so the floor is 5% of the screen, not 30%.
- **Sizes were written without the zoom.** `top` and `left` were divided by the page zoom and the
  strip's width, height, button size, radius, padding and gap were not, so below 100% zoom the strip
  shrank while the placement maths kept aiming at a size it no longer had, and crossing between the
  feed and a player changed the zoom under it. Every dimension is now divided at the moment it is
  written, and rewritten when the zoom changes.
- **Facebook's own player row was rewritten every tick.** After the first move the guard asked "was
  this element seen" instead of "did its place change", so every 800 ms rewrote ten properties,
  measured, and corrected. It is now moved once per element, and again only when the place it was put
  drifts by more than 3 px.
- **The width fit re-applied zoom up to three times**, and the strip and the caption followed each
  apply, so the layout converged in visible steps. Now one refit per element, and only after the last
  apply has had two ticks to settle.

Also: the strip is pinned to the same video while it stays on screen (a preloading second video can
no longer move it), it fades in and out instead of popping, and its three icons are now Google's
Material Design paths (Apache-2.0) instead of hand-drawn strokes - the same 26 px, one weight, the
same shapes Facebook's own player uses. Geometry: 56 px buttons, 6 px gap, 5 px padding, 66x190,
radius 36.

## 2. The four rules from Faceboost's tree

- **A renderer that dies twice in a minute does not reload the same page.** `Recovery.kt`:
  `rendererRecoveryUrl(pageUrl, home, lastLossAt, now)` keeps the page on the first loss and opens the
  feed on a second loss within 60 s, because the page itself may be what killed it. The URL is now
  read inside `runCatching`, because a WebView whose renderer is gone can throw on that read.
- **Only real connection errors show the error panel.** `Errs.isConnectionError` accepts the four
  that mean Facebook cannot be reached (`HOST_LOOKUP`, `CONNECT`, `IO`, `TIMEOUT`). A failed redirect
  during Facebook's own start used to put the panel over a page that was about to load.
- **A retry when he comes back.** If the error panel is up and he returns to the app, the page reloads
  once (at most every 5 s). No permission needed, and no retry loop: the panel only returns if the
  page still cannot be reached. Faceboost does this from a `ConnectivityManager` callback, which
  needs `ACCESS_NETWORK_STATE` - a fifth permission, so it is not taken.
- **WebView settings pinned:** file access off, `file://` access off, safe browsing on, geolocation
  off, so a WebView or OS default change cannot widen what the page can reach.

## 3. Words

The corner menu and the settings screen are Arabic now instead of Arabic-menu-with-English-settings.
The menu's four doors (download, settings, reload, report) keep their order, and the index-to-action
mapping moved into `Menu.actionFor` with a unit test, so a label change cannot open the wrong screen.

## Tested here, and not

- 85 unit tests per variant (was 76): the 9 new ones cover the recovery URL (first loss, second loss
  inside and after the window, a non-Facebook URL, host parsing), the error codes, and the menu
  mapping.
- 8 page harnesses, all green: bar-zoom 29/29 (was 24 - five new cases: a feed post gets no strip, a
  landscape video page keeps it, and width/height/button size are divided by the zoom), fit-valve
  10/10, fit-oscillation 16/16, reel-height-tick 17/17, reel-size 13/13, restore 21/21, scan ALL
  PASSED, visibility 14/14.
- Not tested, because it needs his phone: whether the strip now sits where he wants on a real reel
  and a real video page, how the fade feels, whether the Material icons read better at his zoom, and
  whether the feed still refreshes when he comes back (the visibility spoof is unchanged, so this
  should be as it was in 1.7).
- Not done from the study, on purpose: moving the page layer to a document-start script (needs a new
  library and a full re-test), the settings screen's grouping, the error panel's styling, and the
  feed prefetch. All are in `PLAN-1.8.md`.

## Upgrade

Same package, same signing key (`d944bbd9…53cfc6`), so it installs straight over 1.7 with the login
and settings kept. Same four permissions.

## vc43 (same day): the strip no longer reaches the home screen

He tested vc42 and sent «الازرار العايمه دى الغيها» then «فى الرئسيى»: the strip was still showing on
the home screen. Two leak paths, both in `barTarget()`'s negative question ("is this a feed post?"):

1. a feed video inside a `position:fixed` wrapper was read as "opened", because the fixed-ancestor
   test ran before any feed test;
2. a video in a home carousel is inside neither `[role="feed"]` nor `[role="article"]`, so nothing
   marked it as the feed at all.

The question is now positive (`openedVideo`): a strip only for a video that is on a reel or video
path, or inside a fixed overlay, or - off the home path - the one video covering the content column.
And the feed veto is absolute: anything inside `[role="feed"]` gets no strip, fixed wrapper or not.
Five harness cases pin it: a feed post, a feed video in a fixed wrapper, a home carousel video, a
reel he opened, a watch page he opened. Everything else in vc42 is unchanged.

## vc46 (same day): the cancelled navigation, and a report that can see it

vc45 asked the View to redraw itself once on return. It ran, three times and then four, and the screen
was still black. A View invalidate can only repaint the last frame the renderer produced, so that
experiment was aimed at the wrong layer.

What the recordings showed instead: the WebView's own "Confirm Navigation / Changes you made may not be
saved" dialog. That is the page's `beforeunload` guard, and every navigation we start fires it - the
menu's reload, the panel's retry, the resume retry, the settings save, home, back. Answer "stay" and the
navigation is cancelled. The resume retry hid the error panel *before* reloading, so the result is a
dark WebView with nothing coming.

Three changes:

1. `navigateOnce`: before any navigation we start, `window.onbeforeunload = null` in the current
   document, then navigate. The navigation runs when the script answers or after 150 ms, whichever is
   first, so a page whose JavaScript is busy can never make the back button do nothing. A reload of the
   same page loses no draft, so nothing the guard protects is given up.
2. The error panel is hidden by `onPageStarted`, not before the reload, and the automatic retry no
   longer fires while a document is on its way. A navigation that never starts can no longer leave a
   hidden panel over a page that never came back.
3. One wake attempt per resume, 300 ms in: `dispatchWindowVisibilityChanged(View.VISIBLE)` - the call
   that lets Chrome's frame pipeline run again - then an animation-frame probe, which separates "no
   frame is produced" from "a frame is produced and the page is dark". Nothing in it touches the DOM,
   the scroll position or the size.

The report line now carries `load=/fin=/docAge=/reloads[m,p,r,s]/home=/panel=/dialog=/guard=` and
`wake[winVis/nudge/raf]`. `redraw` and `viewVis` are gone: the first proved nothing and the second
could only ever print the pre-resume value. `dialog` counts page dialogs through `onJsAlert`,
`onJsConfirm` and `onJsPrompt`, which call `super` and change no behaviour.

**Tested here:** 178 JVM tests, all 8 page harnesses green. **Not tested:** the dialog path, the wake
and every number above need his phone; the app cannot produce a `beforeunload` guard by itself, so the
guard clearing is exercised only by Facebook's own page.

## vc47 (same day): measurement only, and two experiments taken out

vc46 tried three things at once. Two of them are gone:

- **Clearing the page's unload guard is removed entirely.** It sat in front of every navigation the app
  started, and a user-intended reload or a trip back to the feed must respect the page's own "changes
  you made may not be saved" warning. With a share sheet open, that warning is the only thing between a
  draft and a lost post.
- **The resume wake is removed**, and with it the animation-frame probe. A View invalidate (vc45) and a
  window-visibility re-dispatch (vc46) were both attempts to make the renderer produce a frame. Neither
  was ever shown to be needed: frames were arriving before and after the black.

What replaced them is measurement, because the open question is no longer "how do we repaint" but "who
replaced the document". The report line now carries:

- `life[... load= fin= commit= docs= docAge=]` - documents started, finished, committed, the number of
  documents that announced themselves, and how old the current one is.
- `docreq[req= same= cache= httpErr= trim=]` - main-frame document requests (the one thing a new
  document must pass), whether the requested URL was the one already loaded, the request's
  Cache-Control class, main-frame HTTP errors, and the last `onTrimMemory` level with its count. A
  memory-pressure discard should show up in the last two.
- `pg[js= bye=ph/ul/bu frz=f/r]` - what the page itself did: navigations it started (`location.reload`,
  `assign`, `replace`, the `href` setter), whether it was told it was leaving (pagehide, unload,
  beforeunload), and whether Chrome froze or resumed it. These come through one bridge method that
  accepts four-letter words from a fixed list and nothing else, because the bridge can be called by any
  frame.
- `at[pause= resume= nav=]` - load/fin/document age at the moment of our own events, so a document that
  changed can be placed before or after anything we did.
- `nav=` in the page block, from `performance.getEntriesByType('navigation')[0].type`.

No behaviour changed: the same five places start a navigation, the same automatic retry (panel up, no
document on its way, five seconds apart), the same `web.onPause()`/`onResume()`.

**Tested here:** 178 JVM tests, all 8 page harnesses green. **Not tested:** everything above needs his
phone; the counters only earn their keep in the first report from a real return.

## vc48 (same day): the crash in vc47, and the one line behind it

vc47 crashed on his phone. The cause was one line added to `shouldInterceptRequest`:

    docReqSame = if (request.url.toString() == web.url) 1 else 0

That callback runs on an interception thread, not the UI thread, and a WebView call from there is a
crash - the WebView is not thread-safe. Nothing before vc47 touched the WebView in that callback, which
is why vc46 was fine.

The fix keeps the measurement: `pageUrl` is a `@Volatile` copy of the document URL, written on the UI
thread in `onPageStarted`/`onPageFinished`, and the callback compares against that. The whole main-frame
block is inside a `try`, touches only the request object and plain counters, and says so in a comment so
the next change does not repeat it. The only remaining `web.url` calls are in `onCreate` and
`onSaveInstanceState`, both on the UI thread.

Everything else in vc47's measurement set is unchanged.

## vc49 (same day): who started the navigation, and why it stalls

Two reports from vc48 (before and after the black) narrowed it: `load` went up by one, `fin` did not,
`commit` did, `docAge` kept growing, and `page[no-measure]` appeared. So a new document committed - the
WebView received it and started showing it - and its `load` never completed, which is why clean.js was
never injected and the screen stayed dark. Not a renderer, not a frame: a document that started and
stopped.

vc49 adds only what answers the two remaining questions.

**Who started it.** `doUpdateVisitedHistory` is the one callback that says whether a navigation was a
reload, and it arrives even when clean.js is not in the new document: `hist[n= reload= cls=]`. Each
main-frame request now also carries `m=` (method: a POST means a form), `g=` (`hasGesture()`: 1 means a
hand touched it), `r=` (`isRedirect()`), and `cls=` - same host+path as the current document, another
path on Facebook, or off-site. No URL text is ever in the report.

**`same` was weak, and is fixed.** It was the last request's verdict against the whole URL, so a single
redirect hop - which Facebook's main frame usually does - overwrote a same-document reload with 0. It is
now a counter over host+path, so nothing can erase it.

**Why it stalls.** `open=load-fin` (how many document loads are open right now), `since=` (ms since the
last main-frame request), `reqsSince=` (how many requests the page made after it), and `stall=1` when a
document is open and nothing has been requested for eight seconds. Together they separate "a document is
open and still fetching" from "a document committed and nothing is moving" - the second is what the
reports showed.

No behaviour changed, and nothing reads the WebView from the interception thread: the URL comparison uses
a `@Volatile pageKey` written on the UI thread.

**Tested here:** 178 JVM tests, all 8 page harnesses green. **Not tested:** the fields only earn their
keep in a report taken with the black on screen.

## vc50 (same day): the guard that was left holding the door

His screenshot showed Chromium's own "Confirm Navigation - Changes you made may not be saved" over a
share sheet with a draft in it, and the report said the main-frame request carried a user gesture
(`g=1`). So the black starts as a navigation he started and the page's `beforeunload` guard stopped.

The app never saw that guard: with no `onJsBeforeUnload` override the WebView shows its own dialog and
owns the `JsResult`, so an answer that never arrives - the app goes to the background with the dialog up
- leaves the navigation started and unfinished, with a document committed and never drawn.

vc50 takes the dialog over:

- `onJsBeforeUnload` returns true and shows our own Arabic dialog: «تسيب الصفحة؟» with «اخرج» and
  «اقعد». Taking it over is the only way to hold the answer; the WebView's own dialog keeps it. This is a
  deliberate, visible change: the guard is our dialog now, not Chromium's. `onJsAlert`,
  `onJsConfirm` and `onJsPrompt` stay on the default behaviour.
- Exactly one pending guard is kept, in one field, and it is answered exactly once. `onPause` answers it
  with cancel - stay on the page, keep the draft - so a trip to another app can no longer leave a
  navigation in limbo. `rebuildWeb` and `onDestroy` answer it before the WebView goes away, and the
  answer is always cancel when the asking WebView is no longer the current one: a guard left hanging
  freezes the page it belongs to, and that is worse than abandoning a navigation.
- No path takes a `JsResult` without either showing a dialog or answering it immediately; if the dialog
  cannot be shown, the answer is cancel.
- `pg[... jsr=guard/<none|pending|resolved|cancelled>/<count>/<was pending at pause>]`.

Also, because the third report showed `nav=back_forward`: `hist[... idx= size= dir=]` now derives the
direction natively - `new`, `reload`, `back`, `fwd` - from the back/forward list size and index, so a
history walk is visible even when clean.js is not in the document.

**Tested here:** 178 JVM tests, all 8 page harnesses green. **Not tested:** the dialog itself, the
answer on pause, and the jsr counters need his phone.

## vc51 (same day): the dialog goes back to the WebView

vc50 took the beforeunload dialog over so the answer could be kept and cancelled on pause. It broke
sharing: tapping a contact in the share sheet is an `intent://` navigation, that navigation is subject
to the page's guard, and once it is held for an answer it is never delivered - after "leave" WhatsApp
still did not open. An intent navigation is one-shot; a normal page load survives being paused, an
intent does not, and re-issuing it is not ours to do.

So `onJsBeforeUnload` now returns false and the WebView answers with its own dialog, exactly as before
vc50. The override stays only to count: `pg[... jsr=guard/default/<count>]` says the page guarded an
unsaved draft, which is the moment the black starts. The pending-guard machinery - the field, the
dialog, the pause hook, the rebuild/destroy hooks - is gone with it, rather than left dead.

What this costs: the guard can again be left holding a navigation across a trip to another app, which
was vc50's theory. It is unproven, and this build cannot test it; what it can still show is whether a
guard appeared at all in the session that goes black, from the count alone.

**Tested here:** 178 JVM tests, all 8 page harnesses green. **Not tested:** the share flow itself - it
needs his phone.

## vc52 (same day): cover the gap, and count the history moves

Two things.

**The curtain.** The reports narrowed the black to a moment: the document is replaced by a history
entry (`nav=back_forward`, `idx` stepping back), the WebView has no frame of its own until that document
commits, so it paints its dark background - and he sees a black page that then returns to the post he was
on. vc52 covers that moment with the picture he was already looking at: on `onPause` the window region
over the WebView is captured with `PixelCopy`, and if a document event arrives within 900 ms of the
resume, that frame is shown over the WebView. It comes off on the first `onPageCommitVisible`, on
`onPageFinished`, on any touch, or after 1.2 s - whichever comes first, so it can never become a frozen
picture he is stuck behind. Nothing about the page, the video or the share path is touched; if the
capture fails, nothing is shown and the app behaves exactly as vc51.

**The history counters.** `pg[... hist=hp/hr/hb/hg/hf]` counts the page's own `history.pushState`,
`replaceState`, `back`, `go` and `forward` through the same bridge and the same fixed word list. Facebook
is an SPA and moves its history constantly; until now only `location.reload/assign/replace/href` were
counted, so a history walk looked like nothing at all.

The app has exactly one history walk of its own: `onBackPressed` -> `web.goBackOrForward(plan.steps)`,
when the plan says the feed is a few entries behind. Nothing else calls back, forward or clearHistory.

**Tested here:** 178 JVM tests, all 8 page harnesses green. **Not tested:** the curtain on a real device -
it is the one part of this build that changes what he sees, and it needs his phone.
