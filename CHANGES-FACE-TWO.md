# Face Two — a second, separate app built from FaceTop 1.14.0

## 1.4.0 (vc45) — the posts are found without asking for the feed marker

Claude's second read (2026-12-31) of the cropped posts: his page carries no `role="feed"`, so the
1.3.6 image rules - written as `[role="feed"] [role="article"] img` - never matched, `feedColumn()`
returned 0, and the fit fell back to the widest block on the page, which is the wrapper that is as wide
as the page. That width is what cuts the posts.

- **The rules name the post, not the feed.** `[role="article"]` and `[data-pagelet^="FeedUnit"]` carry
  the image rule directly, so it applies wherever the post is. Still the post's images only: the page's
  avatars and icons sit outside an article and are not touched.
- **The column comes from the posts when there is no marker.** With no `[role="feed"]`, `feedColumn()`
  measures the posts themselves (the widest of the first eight, capped at `PZ_MAX`) instead of returning
  0. The wrapper is never consulted - it is as wide as the page, and that is the crop.
- With the marker present nothing changes: the feed's own width still decides, then a wider post inside
  it.
- New harness `tools/post-column-harness.js` (7 cases) builds the page he reported - no feed marker,
  posts 500 wide inside a 760 wrapper - and it fails on 1.3.9's clean.js (3 of 7) and passes on this one.
- Not touched: the download path, the ads rule, Saved, the X, back-to-feed, the restore from 1.3.9.

Checked: build, signature, version, 162 unit tests, 20 harnesses. Not checked: his phone.

## 1.3.9 (vc44) — every way back keeps his post, and a kill is told apart from a rebuild

Claude's read of 1.3.8 (2026-12-31, pasted by Ahmed) found the real bug in the restore: `onPageFinished`
restores the anchor only while `now <= restoreUntil`, and `restoreUntil` was set in one place,
`armFeedRestore`. A cold start, a screen Android rebuilt, the dead-page probe and a lost renderer all set
`restorePending` and left the deadline at 0, so the document that followed each of them dropped the post.
His place came back from Back and Home and nowhere else, and "the position is restored on a cold start"
was not true in 1.3.8.

- **One arming function.** `armRestore(deadlineMs)` sets the anchor, the pending flag and the deadline
  together, and every path calls it: Back and Home (8 s, `RESTORE_RETURN_MS`), a cold start, a rebuilt
  screen, the probe's reload and a new renderer (30 s, `RESTORE_COLD_MS`). The rule itself lives in
  `Restore.kt` as pure functions, so it is tested apart from the Activity.
- **30 s, not 8, when the page is built from nothing.** A cold Facebook load on mobile data outlasts a
  warm one; falling back to the feed while his page is still coming is the lost place this change is for.
- **A process id in the saved state.** `fbcProc` is written into the bundle and compared on the way back:
  Android hands a bundle to a killed process too, so every return used to be reported as `back=activity`.
  It is now `back=activity` when the id matches and `back=process` when it does not, and the report
  carries `proc=` for the process that is answering. A bundle written by an older build has no id and is
  reported as `process`, not guessed as a rebuild.
- Not touched: the download path, the ads rule, Saved, the X, back-to-feed, the page layer.

Checked: build, signature (certificate `dc0296...4ba2`, the key already on his phone), version, 162 unit
tests (6 new in `RestoreTest`), 19 page harnesses. Not checked: his phone.

A note on the new test: on 1.3.8's source `RestoreTest` does not compile, because the arming rule it
tests does not exist there - the four paths set two of the three fields by hand, which is the bug. The
case it pins is the cold one: pending, deadline 0, and the post dropped.

## 1.3.8 (vc43) — an X to leave Saved, and a return that keeps his post

His 2026-12-27 note: «لازم عشان اخرج من المحفوظ ادوس رجوع او على زر هوم او البيت يعمل ريفريش اجبارى
ويضيع مكانى», and his own suggestion: «فيه حل زى اكس للخروج من صفحة المحفوظات».

**An X, only where there is something to close.** A 36 dp semi-transparent circle at the top-left,
shown only while the route is /saved and hidden everywhere else. It does exactly what Back does - one
code path, not two - so there is no second rule to keep in step. It appears from
`doUpdateVisitedHistory`, which also fires for Facebook's own in-page route changes.

**Back, Home and the X all keep his place.** `onBackPressed` already stepped back to the feed with
`goBackOrForward` instead of loading it; what it did not do was survive a step that turns into a
reload because the WebView dropped the feed document. Every path that returns to the feed now arms the
post anchor first, with an 8 s deadline so a stale arm can never fire on a later page load.

**Coming back from another app.** The only automatic reload on return is `probeAlive` (the page did
not answer in 3 s). It now waits 4.5 s and stands down when the page is still fetching: a busy page is
not a dead one, and reloading it is the forced refresh he reported.

**What the research settled** (Frost for Facebook's `FrostWebView.onBackPressed` was read directly):
the wrappers do what we do - `copyBackForwardList` + `goBackOrForward`, with Frost skipping repeated
home entries. Nothing in the field does better than history stepping plus a live document. Frost's own
tab tap *reloads* when the page is at the top, which is the behaviour he is complaining about, so it is
not a model. The stronger method (a second WebView so the feed is never left) stays as plan B, for
when a report shows the feed entry is genuinely missing from the history (`hist=hp/hr`).

Checked: build, signature, version, 156 unit tests, 19 harnesses, 28 page-zoom checks. Not checked: his
phone.

## 1.3.7 (vc42) — the fit follows the route, and a tab tap stops rebuilding the page

His 2026-12-26 report on 1.3.6: `pzw=500 natw=500 base=418` (the feed width is right), but
`feed[col=0 arts=0]`, `life[load=7 docs=7]`, `surf[black=1 fix=1]`, and his own words:
«لما بدخل المحفوظ وارجع» the posts are cut again, and «بيحصل ضياع للمنشور».

**The write budget was per document, not per route.** `pzSet < 3` capped the viewport writes at three
for the life of the document, and Facebook navigates inside one document: the three writes went on the
feed, and coming back from /saved the fit was frozen at the width the other route needed. The budget
and the measurement now reset on every address change, so each route is fitted on its own numbers.

**A tab tap was a new document.** Every tab did `loadUrl`, so Saved then Home was two fresh documents:
the feed started at the top, the post he was reading was gone, and the fit started from zero. A tap on
a tab whose page is still behind us now walks the history (`goBackOrForward`) - the live document
stays, Chromium restores the scroll, and nothing is fetched. Only when there is no matching entry
within six steps does it load, and then it arms the app's existing anchor restore so the feed comes
back on the post he left.

**The two new report fields say when they do not apply.** `feed[none rt=saved]` and
`panel[none rt=saved]` - the zeros in his last report were a report copied on /saved, not a broken
measurement, and the route is now printed with them.

**The black screen was the watchdog doing its job.** `surf[check=3 black=1 fix=1]` is one blank frame
found and redrawn, with no reload and no navigation. Fewer viewport writes (the per-route budget) means
fewer full re-layouts, which is what can blank a frame.

Checked: build, signature, version, 156 unit tests, 19 harnesses, 28 page-zoom checks - including one
that fails on the old code: three routes spend the document's write budget, then a fourth route must
still be measured (554, not the frozen 500). Not checked: his phone.

## 1.3.6 (vc41) — the posts arrive whole, Saved takes the Alerts tab, and the panel he could not scroll

His 2026-12-26 report on 1.3.5 — `img[nat=1585x2048 box=426x550 par=426x550 of=cover iw=418 cut=1]`,
the ALMASRIA STEEL ad still on screen (`ads[m=0] s=32`), his screenshot of the Menu page, and his
instruction «ركز على تظبيط المنشورات».

**The feed is fitted to its own column, not to the widest block on the page.** Until now the fit took
the widest block anywhere on the page and that came back 760 on a 360 screen, so the whole page was
drawn at 47% (1.3.3/1.3.4) or clipped at the 65% floor (1.3.5). Facebook's column is about 500 px:
`feedColumn()` measures `[role="feed"]` and the widest article inside it, and that number is the fit.
Nothing else on the page gets a vote. A new address also resets the measurement, so one wide page
visited once cannot leave the feed fitted to a stranger's width for the rest of the session.

**A post's photo is never cut.** His report has the box 8 px wider than the page (`426` against
`iw=418`) and the image drawn `cover`. Two rules, images only, inside a post: the box never runs past
the page, and the image keeps its own shape inside whatever box Facebook gives it -
`max-width:100%`, `height:auto`, `object-fit:contain`. A video is not touched: the feed video is the
app's own fit engine's business (LESSONS).

**The ad was labelled "Ad", and nothing looked for that word.** Facebook's current label in the feed is
a short element whose whole text is `Ad` (or `إعلان`), not `Sponsored`. It is matched as the WHOLE text
of a short element in the post's header, never as a word inside the post - his rule of 2026-12-22 that
a post which only looks like an ad is never hidden still stands.

**Saved replaces Alerts in the bar** (his instruction, 2026-12-26): Home, Search, Messages, Saved, Menu.
`https://www.facebook.com/saved/` is the page its own Menu row opens. The notifications page is
untouched and still opens from a notification or a link; it simply lights no tab, like `/watch/`. No
badge or counter existed anywhere in the shell (checked, not assumed), so there was nothing to remove.

**The Menu page whose last rows he could not reach.** The page he photographed is Facebook's own
`/menu`, and the floor was fitting the page to 554 px while the panel is laid out for 760: its rows
re-wrapped, grew taller than the screen, and the last ones were cut with no way to scroll to them. A
fixed panel wider than the page is now fitted on its own width, so its rows keep the shape Facebook
gave them.

**Two new numbers in the report**, so the next one decides instead of guessing: `feed[col= arts= over=]`
(the column the fit used, and how many posts run past the screen) and
`panel[ch= sh= top= max=]` (the fixed panel's window, its content, and how far it can still scroll).

Checked: build, signature, version, unit tests, page harnesses. Not checked: his phone.

## 1.3.5 (vc40) — a merge that shows it is working, and a reel that keeps the phone's width

His 2026-12-26 report on 1.3.3 (a reel) and his question «التنزيل واقف ليه».

**The download was not stopped.** `dl=2/2/0/0/0/0KB` - two streams started, two finished, none failed -
and `verify=tracks=2 v=vp9:194933ms a=mp4a-latm:194932ms bytes=42154702 ok`: a complete 194.9 s file
with both tracks that passed the read-back check. `mux=none` was misread: a VP9 reel does not go
through the platform muxer, it goes through the hand-written `Mp4Writer`, and that path never set
`lastMux`. The 42 MB against an estimate of 76.7 MB is not a truncation - the duration is whole.
What made it look stopped is that the merge copies 42 MB sample by sample with the notification frozen
at one number. So: `Mp4Writer.write` now reports every 2 MB and the merge's band (92-98%) fills in, the
completion notification already carries Open, and the report says `saved=ok` or `saved=err:…` for the
step that actually decides whether he has a file.

**The page width on a reel.** `pz[pzw=760 natw=760 base=360]` - the reel page was measured at the
760 px cap on a 360 px screen. A reel is one full-screen player, not a desktop column: there the page
keeps the phone's own width and the app's own fit sizes the player, exactly as it did before this work.
Every other page also stops at a floor of 65% rather than being shrunk to where nothing reads.

**Two things I had listed that are not bugs** - checked against the report rather than assumed:
- The three `loading...` labels are Facebook's own buttons (`lbl=` is the label scan, not our UI).
- `vtap took=0:novid` was correct: the tap was at x=726 in a 760 px page and the picture ends at 616,
  so the finger was beside the video, not on it.

Checked: 24/24 page-zoom checks (a reel page is not widened; a very wide page stops at the floor),
19/19 harnesses, 156 unit tests, 0 failures. Version 1.3.5, `versionCode 40`, signed with the Face Two
key. Not checked on his phone.

## 1.3.4 (vc39) — the width was never a scale in a WebView

His 2026-12-25 report on 1.3.3: «المنشورات بقت أكبر ومقصوصة أكتر». `inner=500` with no scale.

**Why 1.3.3 made it worse.** A viewport meta wider than the phone only shrinks the page when the
WebView is allowed to fit that width to the screen, and that is `loadWithOverviewMode` - off by default
in an Android WebView. So the page was laid out at 500 px and drawn at 100%: every post bigger and more
cut, exactly as he said. Chromium on the desktop fits a wide layout by itself, which is why the same
page behaved correctly in the simulation and wrongly on his phone. The simulation could not see a
WebView setting.

**The fix, both halves.** The page layer now writes the scale out with the width -
`width=500, initial-scale=0.72` (the phone's own width over the width the page needs) - and the WebView
turns `loadWithOverviewMode` on, so either mechanism alone is enough.

**Two more things from his instruction of the same day.**
- No screen may open by itself: the automatic battery-exemption prompt is gone. It is the menu's
  "Keep alive (battery)" entry and only runs when he taps it. The notification permission moved from
  launch to the first download, so nothing system-level appears over the feed at startup.
- The meta is written at most three times per document, and never for a change under 24 px. His 1.3.3
  settings report carried `writes=9` - nine full re-layouts of Facebook's settings page.

Checked: 22/22 page-zoom harness checks (the meta must carry `initial-scale=0.72`; a change under
24 px is not written), 19/19 harnesses, 156 unit tests, 0 failures. The shipped block run against the
500 px column with `screen.width` stubbed to 0 writes `width=500, initial-scale=0.72` and the text is
complete. Version 1.3.4, `versionCode 39`, signed with the Face Two key. Not checked on his phone.

## 1.3.3 (vc38) — the base was 980, so the meta was always Facebook's own

His 1.3.1 report, three pages, one number: `pzw=980` everywhere, with `inner=360` on the feed and the
photo page and `368` on settings. `pzw` is the width the script decided to write, and 980 is Chromium's
wide-viewport default, not his screen.

**Why.** `screen.width` is not readable at document start in a WebView, so `dw` came back 0 and the old
base rule took `innerWidth` as the phone - and at document start with `useWideViewPort` that is the
980 px default. Every later pass then believed the phone was 980 px wide, the page fitted it, so it
wrote `width=device-width, initial-scale=1`: the same meta Facebook had already written. The
measurement was never the problem - the base under it was.

**Also, two report fields were being misread**, so they are renamed: `set=` was the settings-route flag,
not "the meta was written", and `pz=` is his own level, not the state. The page block now carries
`pz[pzw= natw= base= writes=]` and `setroute=`, where `writes` is how many times the meta was actually
written.

**The fix.**
1. A base is taken only when it can be trusted: a real screen width, or a layout width that is not the
   980 default. Until then nothing is written and the next pass tries again, by which time the page has
   laid out at the phone's own width.
2. The widest-block measurement from 1.3.2 now only counts a block that straddles the screen edge; a
   block parked off to the side is not a reason to shrink the page.
3. The report fields above.

**What the three reports together prove.** The crop only exists where the content is wider than the
screen: the feed has `par=500 box=500` inside `iw=360` (`cut=1`), the photo page has `box=340
of=contain` (`cut=0`), and the settings tap lands on a `344x673` div inside `368` - the touch is
where it belongs; the desktop pane is simply drawn over the rows. All three follow from one cause.

Checked: 19/19 harnesses green (page-zoom 19/19, four new checks on his own numbers: the 980 default
is refused as a base, the base becomes 360 once the layout settles, a 500 px column widens the page, an
off-screen block does not). The shipped `pageZoom` block was run against a page with a 500 px column
inside an `overflow:hidden` wrapper and `screen.width` stubbed to 0 - the exact 1.3.1 condition - and it
wrote `width=500` with `base=360` and scale 0.72. 156 unit tests, 0 failures. Version 1.3.3,
`versionCode 38`, signed with the Face Two key. Not checked on his phone.

## 1.3.2 (vc37) — the crop: the number 1.3.1 trusted was the clipped one

His 2026-12-25 report, on 1.3.1: «لسه مقصوصة» - the text is still cut.

**Why 1.3.1 changed nothing, measured rather than guessed.** The takeover itself was right: a viewport
meta counts only inside `<head>`, only the first one is read, and swapping Facebook's for ours does
re-lay the page out. Reproduced in Chromium at 360 px: `innerWidth` 360 -> 500 and
`visualViewport.scale` 0.72. What was wrong was the measurement. `document.documentElement.scrollWidth`
reports **360**, not 500, when the wide column sits inside an `overflow:hidden` wrapper - and that is
exactly Facebook's feed. So `pzNeed()` measured the phone's width, asked for `width=device-width`, and
wrote the same meta Facebook had written. The crop never had a chance to move.

**The fix.** The widest laid-out block is measured too, not only the document's scroll width: a bounded
scan (900 elements, at most four times per route, and again when the route changes), skipping anything
shorter than 40 px so a wide divider cannot shrink the page. The wider of the two wins. Reproduced
before and after at 360 px wide (A55's CSS width) against the same clipped-column layout: before, the
quote's text is cut at both edges; after, it is complete and the page is drawn at 0.72. The scan is
what 1.3.1 was missing; the takeover it already had is unchanged.

**Settings.** The same measurement now includes `position:fixed` boxes on every route (it was
`/settings`-only in 1.3.1), so Facebook's own dialog - which is outside the document's scroll width and
is the page whose rows he cannot reach - is measured by its real width and laid out to fit. That is a
hypothesis with a number behind it, not a proven fix: the report's `set=1 pzw= natw=` will say.

Checked: 19/19 harnesses green (page-zoom 15/15, three new checks: a column hidden behind
`overflow:hidden` still widens the page, a wide hairline does not, the scan finds it on the first
pass), 156 unit tests, 0 failures. Version 1.3.2, `versionCode 37`, signed with the Face Two key.
Not checked: any of it on his phone.

## 1.3.1 (vc36) — the page scale that now really applies, and the desktop page that has to fit

His 2026-12-24 report, on 1.3.0: «لسه المنشورات مقصوصة واعدادات الفيس الاصلية مش شغال برضه كله تقريبا».

**What is actually on his screen.** This app shows Facebook's DESKTOP page - the user agent is a desktop
one on purpose (`Cfg.UA`) - inside a 360 px WebView (`inner=360x679 dpr=3` in his own 1.2.6 report).
The desktop feed column is wider than a phone. Laid out at the phone's width, everything past that
column is simply cut off on both sides: a post's photo and its text, and Facebook's own two-column
settings dialog, which then has its pane sitting over the rows.

**Why the page scale - the thing that exists to fix exactly this - never did anything.** A viewport
meta counts only inside `<head>`, and only the FIRST one in the document is read. 1.3.0 created its
meta at document start, where there is no head, so it hung off `<html>` (not read), and then moved it
into the head - behind Facebook's own `width=device-width, initial-scale=1`. The browser read
Facebook's, so the levels still did nothing and the desktop column stayed cut.

**The fix.** The page's own meta is taken over: Facebook's is removed and ours is put first in the
head, so the only meta in the document is ours. And the width is no longer a fixed level: it is the
width the page itself needs, measured from `documentElement.scrollWidth` (plus, on `/settings`, the
widest `position:fixed` box - that dialog is outside the document's scroll width and is the page whose
rows he cannot reach). Chromium then fits that width to the screen, so nothing runs past the layout
and nothing is cut. On a page that already fits, the measurement is the device width and the meta
written is exactly the one Facebook wrote: the change is inert there. The user's level still applies
when the content is narrower than the level asks for. Growth is immediate; shrinking waits three quiet
passes, so a panel that opens wide and closes cannot leave the page small, and a page that keeps
changing cannot make the scale flicker. Capped at 760 px.

**The marker he wants gone.** `__fbcOnline` used to hide Facebook's own «You are currently offline.
Refresh» banner. He asked for the marker to go and for a real answer instead («علامة قطع وإعادة
الاتصال تتشال»), so nothing is hidden any more: the page is told the network is back and Facebook's
own monitor decides what to show.

**Background, without a notification (his choice, 2026-12-24).** No foreground service and no
persistent notification, so nothing here can promise the process survives. What is done: the battery
restriction is lifted for the app - asked once, quietly, on the first return, and afterwards from the
menu's new "Keep alive (battery)" entry - because Doze is what freezes the app and drops its sockets
within minutes. The place in the feed is already saved on every pause (`anchors`, `pos`) and restored
on a cold start. The report carries `batt=0|1` so his next report says which state his phone is in.

**Report.** The page block now carries `pzw=` (the layout width written) and `natw=` (the width the
page said it needed) beside `pz=` and `inner=`, so the next report proves whether the scale applied and
what the page asked for.

Checked: all 19 harnesses green (page-zoom rewritten for the takeover, 12/12), 156 unit tests, 0
failures. Version 1.3.1, `versionCode 36`, signed with the Face Two key (`dc029654…`).
Not checked: any of it on his phone, and whether Facebook's settings dialog is reachable at the new
width - that one is a hypothesis, not a proven fix.

## 1.3.0 (vc35) — the settings rows, and the zoom that did nothing

His 2026-12-23 report, on 1.2.9: Facebook's own settings rows (the Media row) do not open while the
shell is on, and a post's photo comes out cut. Both are the page layer, and both have a number behind
them.

- **The page scale never applied.** 1.2.4 moved the scale out of `document.documentElement.style.zoom`
  and into a viewport meta, and that was the right idea - but the meta was created at document start,
  where there is no `<head>`, and it was appended to `<html>`. A viewport meta counts only inside the
  head, so the three levels did nothing at all. His 1.2.6 report on the feed says it plainly: `pz=95`
  with `inner=360`, where a 379 px layout would have reported 379. The meta now goes into the head and
  is moved there on the first `readystatechange`, so it lands before the page is laid out; the width
  is written without `initial-scale` (`width=379`), because an explicit `initial-scale=1` keeps the
  scale at 1 and the wider layout then runs off the screen instead of fitting it. The base width is
  the screen's own, read from `screen.width / devicePixelRatio` when the document is already scaled or
  when `innerWidth` is the WebView's 980 px default, so no pass can walk the layout wider and wider.
  Pinned by `tools/page-zoom-harness.js` (20 checks).
- **Facebook's settings rows: the app was squeezing the dialog.** The app adds no element and no
  handler to that page - his 1.2.4 report proves it (`tap[swallow=0 vnav=0]`, and both `pointerup` and
  `click` recorded on the row's own `span`, neither prevented). What it does add is the fit rule
  (`body{min-width:0}`), which drops Facebook's own minimum width; on a phone that squeezes the
  settings dialog's two columns into the screen width until the section's pane sits over the rows. The
  same report shows the consequence: the second tap's `pointerup` is on the row's span at y=241 and its
  `click` lands on a 352x618 div at y=225 - the pane, not the row - so Facebook's row never sees the
  click. The fit rule is now left out on `/settings` routes only (feed and every other page keep it),
  and the report carries `set=1` on those pages so the next report says which branch ran.
- **A tap is not taken for a video it is nowhere near.** The video-tap guard asked the structure first
  (`videoOf`), so a row living in a container that also holds a video was taken, prevented and spent
  on that video. The finger's own position now decides: a tap is the video's only when it lands inside
  the picture's box or in the player's own small wrapper. Pinned by `tools/settings-harness.js`.
- **The crop's numbers are in every report.** The `img[...]` measurement sat inside the video branch,
  so a post with a photo and no video carried no numbers at all - the one report that would settle the
  crop could not. It is now printed on every report, with `cut=` for a box that runs past the screen.
  Nothing about the photo's layout was changed: the fix waits for his numbers (`nat`, `box`, `par`,
  `of`, `iw`, `cut`).

Checked: `node` on all 19 harnesses, all green (shell 21/21, settings 20/20, page-zoom 20/20,
bar-zoom 61/61, restore 34/34, and the other 14). Version 1.3.0, `versionCode 35`, so it installs over
1.2.9. Not built here: this environment has no Android SDK, no Gradle and not the Face Two key
(`~/.face2/keys/face2.keystore`), so the APK is cut on the build machine that holds the key:

```sh
export FACE2_KEYSTORE=/path/to/face2.keystore
export FACE2_KEYSTORE_PASS=...
gradle assembleRelease
apksigner verify --print-certs app/build/outputs/apk/release/app-release.apk   # CN=Face Two
aapt dump badging ... | grep ^package                                          # 1.3.0, vc35
```

Not checked: any of it on his phone.

Ahmed asked (2026-12-22) for a separate copy of FaceTop he can install beside the working app, so he
can try the new shell without touching the copy he uses every day.

Same code as FaceTop 1.14.0. The only differences are the ones an app needs to stand on its own:

| | FaceTop | Face Two |
|---|---|---|
| applicationId | `com.ahmed.fbclean5` | `com.ahmed.facetwo` |
| app name | FaceTop | Face Two |
| launcher icon | navy, white download arrow + teal bar | orange `F2` |
| signing key | FaceTop key (`8bbbaf92…`) | its own key, `CN=Face Two` |
| versionName / versionCode | 1.14.0 / 99 | 1.14.0 / 1 |

**Where this file stops.** The rounds below are written up to 1.1.5 (vc18). The code on this branch
is **1.2.9 (vc34)**, and the rounds between 1.1.5 and 1.2.9 are not written up here: read the code and
`git log` on the branch for what changed after 1.1.5. The version row above is the 1.14.0 starting
point, not the current build.

Everything else is untouched: the download picker, ad hiding, return-to-the-same-post, the comment
collector, settings, the top bar + five tabs shell (on by default), the report line and the log.

User-visible strings that named the app were changed to "Face Two" so a report or a notification
cannot be mistaken for FaceTop's: the report prefix (`Face Two report …`), the shared log subject, the
download notification title, and the shell's logo (now `F2`).

## Build

```sh
export FACE2_KEYSTORE=/path/to/face2.keystore
export FACE2_KEYSTORE_PASS=...
gradle assembleRelease
```

The keystore is `face-two/keys/face2.keystore`, alias `face2`, SHA-256
`DB:AC:56:81:A3:11:BB:0C:3C:70:C2:5D:52:76:9B:78:09:80:97:8F:91:A4:DF:5C:28:2E:55:DD:81:AF:7D:AA`.
It is Face Two's own key: nothing here can sign over FaceTop, and FaceTop can never install over Face Two.

## Checked before delivery

- `assembleRelease` clean, APK signed v2 with the key above (`apksigner verify`).
- 155 unit tests, 0 failures. All 17 page harnesses pass (shell 14/14).
- Not checked: how it looks on the phone, and the shell's tab addresses inside his logged-in session.

## 1.14.1 (vc2) — the overlap, the floating button, English, width and type

His screenshot from the phone (2026-12-22) showed the first post line under the top bar and a comment
under the tabs, text cut on both sides, and the app's floating button over the page.

- **The room is the app's now, not the page's.** The WebView is laid out between the two bars instead
  of behind them, so nothing can sit under a bar whatever Facebook renders and whatever the page zoom
  is. The page layer's own padding is off (the app passes 0) and Facebook's own top banner is still
  hidden. The bars are effectively opaque now: the page no longer scrolls under the glass.
- **The floating button is gone** from Face Two. It opened the app menu; the Menu tab opens the same
  menu, so nothing is lost.
- **English UI:** tabs (Home, Videos, Friends, Notifications, Menu), every menu item, the search
  dialog, the error panel and the shell switch in the settings.
- **No side clipping:** with the shell on, the page is told to fit the width
  (`max-width:100%`, `min-width:0`, `overflow-x:hidden`), because Facebook's desktop layout is wider
  than a 360 dp screen. His report had pz=100 and textzoom=100, so zoom was not the cause.
- **Bigger, bolder type:** tab labels bold and auto-sized 9–14 sp (was 10.5), tab icons 26 dp, the F2
  logo 23 sp, top bar 60 dp and tabs 72 dp.

Checked: clean release build, signature, package/version from the APK, the new rule inside
`assets/clean.js`, 155 unit tests with no failures, all 17 page harnesses (shell 15/15, after the
harness was taught the second shell rule). Not checked: the look on his phone.

## 1.0 (vc3) — English throughout, and a shell that looks like the official app

His decision (2026-12-22): carry Face Two to a first stable release called 1.0.

- **English everywhere.** Every user-facing string in the app is English now: the settings screen and
  all its switches and sliders, every dialog and toast, the download and compression notifications,
  the collector's messages and its CSV headers, the error and diagnostics screens, the search box and
  the error panel. The only Arabic left in the code is what the page layer matches on (Facebook's own
  Arabic labels such as "مموّل" and "عرض المزيد"), which is not text the app shows.
- **The shell now copies the official app's chrome.**
  - Flat bars instead of the glass panel: white `#FFFFFF` in the light theme, `#242526` in the dark
    one, with a hairline `#E4E6EB` / `#3E4042` edge. No gradient, no rounded corner, no elevation.
  - The tab you are on is Facebook blue `#1877F2` in both themes; the others are `#65676B` (light) /
    `#B0B3B8` (dark), the same greys the official app uses.
  - Top bar 56 dp with 24 dp icons and 44 dp touch targets, logo on the left in an English layout,
    search / messages / notifications on the right - the official arrangement.
  - Tab bar 56 dp, 24 dp icons, labels 11 sp bold that shrink to 9 sp rather than being cut.
- Version 1.0, `versionCode 3`, signed with Face Two's own key (installs over 1.14.1).
- The way back is untouched: Settings -> "Official app look (top bar + tabs)" turns the shell off and
  the page is exactly FaceTop's.

Checked: clean release build, signature and package/version read back from the APK, 155 unit tests
with no failures, all 17 page harnesses, and an audit that no Kotlin string shown to the user is still
Arabic. Not checked: the look on his phone - there is no emulator here, so the sizes are measured, not
seen.

## 1.0.3 (vc6) — the round of fixes after his first tests

- **The feed stopped after one post.** 1.0's width rule (`overflow-x:hidden` on `html,body`) made the
  document itself the scroller, so Facebook's feed never asked for the next page. Removed. What is
  left is only `body{min-width:0}` and `div[role="main"]{max-width:100%}`, which say nothing about
  overflow or height.
- **The comment box could not be tapped.** The double-tap guard refused the second tap blindly; his
  report showed `tap[swallow=4]` with the taps in the middle of the page. It now asks the page what is
  under the finger (`elementFromPoint`) and refuses the second tap only on the page's own background.
  A field, a button or a link always gets its taps; an unanswered question also passes.
- **"Notifications" was cut** to "Notificati" in a fifth of a 360 dp bar. The tab is called **Alerts**.
- **The keyboard covered the page.** The activity now declares `windowSoftInputMode="adjustResize"`,
  so the window shrinks and the page sits above the keyboard instead of under the tab bar.
- **Facebook's round pencil button** (it opens "New message") is hidden by its accessible name only:
  `[role="button"][aria-label*="New message" i]` and the Arabic equivalent. The comment box and every
  other button are untouched.

Checked: build, signature, package/version from the APK, `windowSoftInputMode` read back from the
built manifest, the new rules present in `assets/clean.js`, 155 unit tests, 17 harnesses. Not checked:
any of it on his phone - especially whether the pencil's aria-label on his account matches the rule.

## 1.0.6 (vc9) — the keyboard, the background, the lowest button, and the player box

- **The tab bar steps out of the keyboard's way.** While the keyboard is up the tab bar is hidden and
  the page takes its height, so a reply box at the bottom of the page is not half under the bar. The
  keyboard is detected from the window's visible frame (no extra library, same behaviour on every
  supported Android).
- **Text size reset to 100, once.** A stored 159 made every page huge; the slider still works after it.
- **The page is no longer paused when he leaves the app.** `WebView.onPause()` stops JavaScript
  timers, and Facebook reads that silence as a dropped connection - the white "Your internet
  connection was restored" banner. It is called only when the activity is really finishing, so the
  page, its socket and its place are all still there on return, with no reload and no restore.
- **Auto refresh is off by default** (his rule: no automatic refresh).
- **"Download the lowest" now means it.** Every rendition in his manifest reported the same
  `height`, so the minimum tied and the first row - 540p - won. The height now comes from the
  rendition's own label ("144p"), with bitrate as the tie-break. A unit test reproduces his exact
  list (540 down to 144) and asserts 144p is chosen.
- **The video player's box is not ours to clamp.** `div[role="main"]{max-width:100%}` was moving
  Facebook's player (his two reports: the same `paused=0`, but the video box at x=-70 and 350x300).
  Removed; only `body{min-width:0}` is left.

Checked: build, signature, package/version from the APK, the rules read back from `assets/clean.js`,
156 unit tests with no failures, all 17 page harnesses. Not checked: any of it on his phone.

## 1.0.7 (vc10) — video: nothing of ours on it, and no fit pass

His decision (2026-12-22): no popup player work, videos play in the feed, and nothing of ours sits
over a video or resizes it.

- `fitReels()` returns at once while the shell is on: no width fit, no height write, no transform on
  a video element. The picture is Facebook's to lay out.
- The three-button strip (sound / pause / fullscreen) is not drawn in the shell build. One control is
  left: an **X** in the top-right corner of the picture, which closes the video (Back). It sits in the
  one corner Facebook leaves empty - its back arrow is top-left and its controls run along the bottom.
- Not done, on purpose: centring the video. The last time anything of ours touched the player's
  container (the `role=main` clamp in 1.0.3) it moved the video to x=-70 and broke playback. If it
  still reads as off-centre, the safe next step is `object-position:center` on the video element only.

Checked: build, signature, version, all 17 page harnesses (player-button, fit-valve, fit-oscillation,
reel-size, reel-height-tick included), 156 unit tests. Not checked: the X on his screen.

## 1.0.8 (vc11) — ads: the same markers, read precisely

His rule (2026-12-22): ads are many, but a wider filter costs him real posts, so identify the
sponsored unit itself and leave anything uncertain visible.

- The exact marker is unchanged and decides on its own: `[data-ad-rendering-role]` / `[data-ad-preview]`.
- The label fallback is tighter in two ways. "Sponsored" must be a whole word, so a real post that
  says "sponsored by ..." is not hidden. And the label is only looked for in the post's header (the
  first 200 characters, where Facebook prints it), never in the body.
- The Arabic spellings are matched as whole words too: «مموّل», «مُموَّل», «ممول», «ممولة»,
  «إعلان ممول». A post whose text merely contains «الممول» no longer matches.
- Nothing was widened. A unit-style check of the pattern: "Sponsored" and "Sponsored · 2h" match;
  "sponsored by our partner", "منشور عن التسويق الممول جدا" and "الممولة" do not.

Checked: build, signature, version, the new rule read back from `assets/clean.js`, 156 unit tests,
all 17 page harnesses. Not checked: on his feed.

## 1.0.9 (vc12) — one X, and only where it belongs

- The reels page already carries Facebook's own close button in its header. Ours is not drawn on the
  reels routes at all now, so that screen has one X, the site's own.
- The X we do draw (the feed overlay player) is a 22 px glyph in the same 56 px target, in the
  top-right corner of the picture. At 30 px it read as a big white cross over the video.
- Everything else is 1.0.8: no fit pass and no geometry change on any video while the shell is on, the
  ads rule tightened, the background pause removed, the lowest-quality button fixed.

Delivered through catbox this time (`https://files.catbox.moe/49wvii.apk`): gofile.io was not
answering from the build machine (timeouts on the upload endpoint and on its home page), and the
downloaded file was checked against the built APK's MD5.

## 1.1.0 (vc13) — the strip he knows, with the playback that works

His choice (2026-12-22): the shape from the earlier build - three buttons over the picture - with
today's working playback, i.e. without the `role=main` clamp that froze it.

- The three buttons (sound / pause / fullscreen) are drawn again, as the strip they were before the
  shell work hid them.
- The fit pass still does not run while the shell is on, and nothing of ours writes a size or a
  transform on a video element: the playback path is the one that works, not the one that froze.
- The close control is its own small X (20 px glyph, 44 px target) in the top-right corner of the
  picture, drawn only in the feed overlay. It is not drawn on the reels routes, where Facebook's own
  close button is already there - one X per screen.

Checked: build, signature, version, all 17 page harnesses, 156 unit tests. Not checked: on his phone.
Delivered on catbox (gofile.io was timing out from the build machine); the downloaded file was checked
against the built APK's MD5.

## 1.1.1 (vc14) — the two fixes the review pointed at

From the 1.0.3 / 1.1.0 comparison (2026-12-22):

- **Reels is fitted again.** `fitReels()` no longer returns on the reels routes while the shell is on:
  the width fit is what makes a reel fill the screen instead of sitting small against the left edge.
  In the feed and in posts it still never runs.
- **A tap on a feed video no longer leaves the feed.** A capture-phase click listener takes a tap
  that lands on a `<video>` inside `[role="feed"]`, stops Facebook's navigation, and clicks the play
  button Facebook itself draws on that video (falling back to `v.play()`). Only that case: a tap
  anywhere else on the page, and any page that is not the feed, is untouched.
- Nothing else changed: the three-button strip, the small X in the picture's corner, no
  `role=main` clamp, ads rule, background pause, lowest-quality button.

Checked: build, signature, version, 156 unit tests, all 17 page harnesses, JS parses.
Not checked: on his phone - the tap interception is the one that needs his eyes.

## 1.1.2 (vc15) — the double tap on a feed video

His instruction (2026-12-22): the side video page opens when he double-taps a video, and that is what
must stop. Single-tap behaviour stays as it is in 1.1.1.

- The double-tap guard now also refuses the second tap when the first one landed on a `<video>` - and
  only on the main feed (`location.pathname` is `/`). Elsewhere a tap on a video keeps exactly the
  behaviour it had.
- The guard still never refuses a tap on a field, a button or a link: the comment box keeps every tap
  it gets, which is what the 1.0.2 version of this code fixed.
- The scroll-follow change made for the strip was reverted before this build: the video path is 1.1.1's.

Checked: build, signature, version, 156 unit tests, all 17 page harnesses. Not checked: on his phone.

## 1.1.3 (vc16) — back to the 1.0.3 video path, minus the rule that froze it

His instruction (2026-12-22): 1.0.3 as the base, remove the `div[role="main"]` clamp, change nothing
else about video.

- The fit pass runs again everywhere, as it did in 1.0.3.
- The strip is the three buttons (sound / pause / fullscreen), and nothing else of ours is drawn on a
  video: no X, no extra control.
- No tap interception: a tap on a video behaves exactly as it does in the site.
- The `role=main` clamp is not there - that rule is what moved the player to x=-70 and froze it.
- One deliberate difference from 1.0.3: its stylesheet also carried
  `html,body{max-width:100%;overflow-x:hidden}`, and that rule is what made the feed load a single
  post. It is not restored; the smallest form (`body{min-width:0}`) is kept, which still lets the page
  fit the width without turning the document into the scroller.
- Everything that is not video is untouched: English UI, the official-look shell, the keyboard and tab
  bar behaviour, the text-size reset, no background pause, the ads rule, the lowest-quality button.

Checked: build, signature, version, 156 unit tests, all 17 page harnesses. Not checked: on his phone.

## 1.1.4 (vc17) — a video tap stays in the feed, at the WebView's own hook

Approved approach (2026-12-22): keep 1.0.3's video path, and stop the navigation that takes him into
the post page - at the Android level, with our own code, not with a synthetic click.

- `FbWebView` already asked the page what is under every tap (`elementFromPoint`); it now also records
  when that answer was a video (`lastVideoTapAt`), and exposes `touchedVideoWithin(ms)`.
- `shouldOverrideUrlLoading` cancels a navigation only when both hold: the last touch was a video no
  more than 800 ms ago, and the target is a post, a permalink, a reel, a video page or `/watch/?v=`.
  Anything else navigates exactly as Facebook asked.
- After cancelling, `playVisibleVideo()` plays the largest visible `<video>` by calling the element
  itself. Faceboost's own notes (`PipScripts.kt`) say why a synthetic click cannot do this: Facebook's
  player checks `event.isTrusted` and ignores events no finger produced, while `play()` works.
- The comment box is 1.0.6's fix: the tab bar hides while the keyboard is up (measured from the
  window's visible frame) and the page takes its height.
- Not in this build: our X on a video, the click interception from 1.1.1, any PiP or floating window,
  and the fit guard from 1.0.7 - the fit runs as it did in 1.0.3.
- Still carried from earlier builds and untouched here: English UI, the official-look shell, the text
  size reset, no background pause, the tighter ads rule, the lowest-quality button, the hidden
  Facebook compose button.

Checked: build, signature, version, 156 unit tests, all 17 page harnesses. Not checked: the navigation
guard on his phone - it depends on what his own Facebook page reports under a tap.

## 1.1.5 (vc18) — the tap lands on the player box, and the video can start

From his 1.1.4 report: the tap target was `div[role=presentation]` labelled "Video player", not the
`<video>` element, so a guard that required a video under the finger never matched; and `paused=1`
afterwards, so nothing played.

- The page-side hit test now counts the presentation wrapper that holds a video as the video, so the
  ordinary feed video is recognised exactly like the one that behaved.
- `mediaPlaybackRequiresUserGesture = false` on the WebView: a `play()` the page did not ask for was
  being refused, which is why the element stayed paused after the navigation was cancelled.
- The report has a new `vnav=` counter: how many navigations were cancelled as video taps.

Checked: build, signature, version, 156 unit tests, all 17 page harnesses. Not checked: on his phone.
