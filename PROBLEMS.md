# Problems he reported, and what was behind them

A running record. **Review this file before cutting any build**: every entry is something he felt
on his phone, with the cause that was actually found, so a new change is checked against the whole
history rather than the last complaint. Newest first. `LESSONS.md` holds the engineering rules these
entries produced; this file holds the reports themselves.

---

## 2026-12-23 · "Facebook's own settings rows do not open, and the posts' pictures are cut" (1.2.9, fixed in the next build)

**He said:** «أزرار ضبط الفيسبوك نفسه مش بتفتح» and «والمنشورات المقصودة» - with the shell on, tapping
a row in Facebook's own settings (Media, for one) does nothing, and a post's photo comes out cut.

**What his reports say.** On `/settings/` (1.2.4): `tap[swallow=0 vnav=0]`, and the tap probe records
`pointerup` **and** `click` on the row's own `span`, neither of them prevented. So the app is not
eating the tap, and it adds no element to that page at all (the strip is never built there - there is
no video to build it for). The second tap in the same probe is the finding: `pointerup` on the row's
span at y=241, `click` on a `div` 352x618 at y=225. The click landed on the section's pane, not the
row, so Facebook's row handler never ran. On the feed (1.2.6): `pz=95` with `inner=360`.

**Cause, two parts, both the page layer:**
1. The page scale never applied. 1.2.4 wrote the scale as a viewport meta, created at document start
   where there is no `<head>`, so it was appended to `<html>` - and a viewport meta counts only inside
   the head. The levels did nothing: `pz=95` and `inner=360` is the proof, since a 379 px layout
   reports 379. The desktop page therefore stayed at the device width, at scale 1, which is what
   squeezes a desktop dialog into 352 px and what makes a photo's box wider than the screen.
2. The fit rule (`body{min-width:0}`) drops Facebook's own minimum width on every page. The feed wants
   that; Facebook's settings dialog does not - with the minimum gone, its two columns collapse into the
   screen width and the section's pane ends up over the rows. That is the y=241 / y=225 pair above.

**Fix:** the viewport meta goes into the head (and is moved there on the first `readystatechange`),
written as `width=379` with no `initial-scale` so Chromium fits the wider layout to the screen instead
of running it off the edge; the base width comes from the screen itself when the document is already
scaled or reports the WebView's 980 px default. The fit rule is left out on `/settings` routes only.
And the video-tap guard no longer takes a tap that is nowhere near a picture: the finger's position
decides, not a video that merely shares a container.

**Measured, not fixed yet:** the photo crop. The `img[...]` measurement only ran when a video was on
screen, so no report carried it; it is now in every report (`nat`, `box`, `par`, `of`, `iw`, `cut`).
The next report with `cut=1` and a `box` wider than `iw` is a screen cut; `of=cover` with a box that
fits is Facebook's own crop. Nothing about the photo's layout is changed until that number exists.

**Harnesses:** `tools/settings-harness.js` (20 checks) and `tools/page-zoom-harness.js` (20 checks),
both red on the previous code (12/20 and 12/16) and green now.

---

## 2026-12-12 · "black again, and it reloads when I come back" (1.8 vc44 → vc45, open)

**He said:** «للاسف سواد برضه» and «واعادة تحميل». His recording opens on the WebView's own
"Confirm Navigation / Changes you made may not be saved" dialog, with a dark page behind it.

**What the reports said:** vc45's single `invalidate()` ran on three resumes, then four, and changed
nothing. `viewVis=1/1/0>1/1/0` was read in the animation phase, before the traversal that dispatches
window visibility, so it could only ever print the pre-resume value: it carried no information. The
useful line was `page[no-measure]` - clean.js is injected at `onPageFinished`, so a document without it
had been replaced or was still loading.

**Cause, as far as the code can say:** every navigation we start (the menu's reload, the panel's retry,
the resume retry, the settings save, home, back) fires the page's own `beforeunload` guard. Facebook
registers one while a draft is unsaved, so the navigation becomes that confirm dialog. Answer "stay"
and the navigation is cancelled - and the resume retry had already hidden the error panel before
reloading, so the app is left on a dark WebView that will never draw. We never saw the dialog: there is
no `onJsConfirm`/`onJsAlert` in the app, so the WebView's own dialog answers and the report learns
nothing.

**Fix (vc46):** clear the page's unload guard before any navigation we start (`window.onbeforeunload =
null`; the navigation runs when the script answers or after 150 ms, so a busy page cannot make back do
nothing); the error panel is hidden by `onPageStarted` instead of before the reload, and the automatic
retry no longer reloads while a document is on its way; and the report now counts loads, finishes,
document age, each navigation site by name, the panel state at resume, page dialogs and guards cleared.
The one wake attempt moved from a View invalidate to `dispatchWindowVisibilityChanged(VISIBLE)` plus an
animation-frame probe.

**Update (vc47):** he tried the same sequence with «احتفظ بمكاني» off: the black was still there,
only shorter, and the refresh faster. So the spoof does not cause the black - it delays the reload that
produces it. The guard clearing and the resume wake came out of the build, and vc47 is measurement only:
main-frame document requests, whether the page started a navigation itself, whether it was told it was
leaving, whether Chrome froze it, and a snapshot of the document counters at each of our own events.

**Not proven:** that this is the whole cause of the black. vc46's report line is built to say whether
a document was replaced, by which path, and whether a frame arrived at all.

---

## 2026-12-12 · "the buttons are in the wrong place, they show in the feed, vanish in the video, and jitter" (1.7 vc41, open)

**He said:** the fullscreen button and the two beside it are in the wrong place: they show up in the
main feed, disappear inside a video page, and grow and shrink several times before they settle.

**Cause, four parts, all in `clean.js`:**
1. The strip's only gate is `isReel()` (line 131) = `/reel` path or `onFullscreenVideo()`. That
   predicate asks the wrong question. In the feed, a full-width portrait video post passes it (the
   `position:fixed` ancestor check runs before the `[role=article]` check and returns true early), so
   the strip appears over an ordinary post; on a video page a landscape video fails it (`vh <= vw`),
   so `barTick` sets `display:none` and the strip is gone. Same predicate, both errors.
2. Its size is written in style px with no zoom division - capsule `66x182` (413-414), button `56`
   (371-377) - while its position is divided by `zh` (553-554). `pageZoom()` clears the document zoom
   on `/reel` paths and restores it elsewhere (608-612), so crossing feed and player changes `zh`,
   the strip grows or shrinks with it, and its rendered size no longer matches the `ROW_W/ROW_H` the
   placement math uses. This is LESSONS §8 again, on the other axis.
3. Facebook's own player row is rewritten every tick: once `g.__fbcMoved` is 1 the `continue` guard
   (497) no longer skips it, so every 800 ms writes 10 properties, measures, and writes a correction
   (483-513). Two or three groups means four to eight forced layouts per tick.
4. The fit re-applies zoom up to three times (`f.tries < 2` at 205-213, `fitApplied()` allowing 3 per
   path at 152-158) and runs every other tick (624). Each apply changes the picture rect, and both
   `barTick` and `capTick` follow it, so the strip converges over two or three steps. `mainVideo()`
   (336) picks by largest area, so a preloading second video can move the target too.

**Proposed fix (not built):** one `barTarget()` predicate - a video whose visible area is at least
30% of the screen, on the reel path or in the fixed overlay or the main column - replacing `isReel()`
as the strip's gate and leaving `isReel()` to the caption and the fit; every size divided by `zh`
with a rewrite when `zh` changes; Facebook's row moved once per element and only re-moved on a >3 px
drift; one fit apply, two ticks of settling, at most one refit; the strip pinned to the same video
while it is on screen. New harness cases: `zh` at 0.77 and 1, a full-width feed post (strip hidden),
a landscape video page (strip shown), and a write counter that must be zero on a tick with no change.

---

## 2026-12-09 · "the buttons got smaller, they look ugly, and they hang" (1.7 → 1.7 vc40)

**He said:** «الازرار صغرت وشكلها وحش وبتعلق», with a screenshot: a tall narrow capsule with a thin
white outline at the left of a 144 px picture, hanging down past it over the page avatar, the Follow
row and the caption, with three small icons inside - one coloured emoji and two thin text glyphs.

**What the numbers said:** `bar=80,423,50x138 n=3` with 44x44 hit areas. The picture was 144 tall,
shorter than the 154 the strip needed, so the old placement rule put the strip *under* the picture:
straight over the avatar and the caption. The three glyphs were `🔊 ⏯ ⤢` - an emoji, a media glyph
and an arrow at three different weights.

**Cause, three parts:**
1. size: 44 px buttons with a 22 px glyph in a 50 px capsule, which is small to hit and small to read;
2. look: a 1 px white outline with a translucent fill reads as a wireframe on a black page, and the
   emoji could never match the two text glyphs beside it;
3. the "hang": the strip sat on top of the avatar, the Follow row and the caption, and taps in the
   capsule's own padding fell through to those elements. Nothing about the press showed until the
   video answered, because there was no pressed state.

**Fix:** 56 px buttons with 26 px drawn icons (speaker, play/pause, four corner brackets - one weight,
one colour, no emoji), a solid dark capsule with a soft shadow and a barely-there border, a pressed
state on pointerdown, the capsule itself taking taps so nothing falls through, and a new placement
order: the free gutter left of the picture first (his page had 72 px of black there), then inside the
picture at its left edge, and never below the picture again. `tools/bar-zoom-harness.js` now pins the
geometry: his exact page, the gutter, the never-below rule, and the size written in page space.

---

## 2026-12-08 · "if I open a side profile and play a video it does a stupid reload" (1.7)

**He said:** «لو دخلت بروفايل جانبى وشغلت فيديو بيعمل اعادة تحميل غبى», and on the phone call that
followed: a lot of zooming in and out, repeatedly. He sent a 13 s recording: a skeleton, then a small
video in a large black field with the profile header and the rail beside it, then the picture grown to
full width, then small again with our button row under it.

**His report line from 1.6 on that page:** `path=reel ovl=0 inner=360x735 pz=77 fit=1 zoomedAt=8
k=1.55 fitwhy=refit k=1.55 tw=420 pic=68,271,223x125 of=contain vg=641x360 zh=1`.

**Cause:** the reel width fit ran on a page that is not the reels player. A profile video carries a
`/reel/` address, so the path test said "reel", and the fit zoomed the box around the player to
k=1.55. The grown player plus its fixed-width side rail came to 420 px on a 360 px screen. The refit
solves for the zoom that just fits, but the rail does not scale with the zoom, so no zoom lands
inside the screen: it undid the fit and the next 800 ms tick applied it again. Every write also makes
Facebook rebuild its player, which wipes the per-element "leave it alone" flags, so it never gave up.
His video is landscape (`vg=641x360`), and the fit is only meaningful for a portrait reel.

**Fix:** the width fit refuses a landscape video (it already spans the width, so the zoom can only
push the player off the screen), and a page-level breaker stops the fit on any page that keeps
refusing it - three applies or two refusals on one path - until the path changes. The report line
carries `fit[a= r= d=]` so the next report says whether the breaker tripped. Reproduced and pinned by
`tools/fit-oscillation-harness.js`, 16 checks.

---

## 2026-12-08 · "any back inside the app should take me to the main page" (1.7)

**He said:** «ضيف اى رجوع فى داخل التطبيق ترجع للرئيسى», then «وتجنب الاخطاء السابق», then the
consolidated form: back anywhere goes to the main page and never unwinds history; on the main page
two presses exit the app. Messages, notifications, an opened post, its comments and every other
screen are included.

**Cause:** `onBackPressed` did what a browser does. It walked history one entry at a time
(`web.goBack()`), and only a video page had a special case. So from messages, a post or its comments,
one press went one screen up, not to the feed.

**Fix:** one rule, in `Back.plan` and unit-tested. On the feed: nothing happens to the page, the first
press only arms the exit and the second leaves. Anywhere else: the feed is reached in a single press,
by stepping straight to the feed entry when it is in the history (instant, keeps the feed as it was)
or by loading it when it is not.

---

## 2026-12-08 · "the three buttons look like the official app" (1.7)

**He said:** «حاول تنقل الازرار الثلاثة», «اللى تحت المنشور فى المنتصف بنفس الترتيب مش مشكلة», and the
reason that matters: «عشان متلخبطش بينه وبين الرسمى» — the app must not be mistakable for the official
Facebook app.

**Cause:** our own control row (sound, play/pause, fullscreen) sat centred across the bottom of the
video, which is exactly where Facebook's own player controls sit. The one piece of custom chrome in
the app was drawn in Facebook's own place, so it read as Facebook's.

**Fix:** a vertical strip with a light border down the left edge of the video, centred on its height,
same three buttons in the same order. Facebook's reels leave that edge empty (caption bottom-left,
like/comment/share rail bottom-right, back arrow top-left). It writes only when its numbers change,
so a steady tick no longer touches the page.

**Still the same as Facebook:** the header, the tab bar and the feed itself are Facebook's markup,
which the app loads rather than redraws. Changing those is a design decision, not a tweak.

---

## 2026-12-08 · "the feed goes back to the top when I come back" (1.6)

**He said:** «حاول توقف الاوتوريفريش ضرورى», and the diagnostic that pinned it: «مجرد مخرجت اكلمك» —
it happens the moment he leaves the app to answer a message and comes back.

**Cause:** two things. Ours: nothing reloaded on resume, but the page was reloaded from the network
in the two cases where Android had taken something away — the screen being rebuilt after the process
was killed, and the page's own process dying under memory pressure. And Facebook's: the feed
revalidates itself when the page becomes visible again.

**Fix:** a rebuild asked for while he is in another app waits until he is back (one load instead of
two); the page is never told it left, so Facebook's revalidation does not fire, with a setting («Keep
my place», on by default) to turn that off; and the report line now says which case it was
(`back=activity|renderer|cold`).

---

## 2026-12-08 · "a zip to extract is extra work" (1.6 → 1.7)

**He said:** «عاوز ارجع لنظام apk تنصيب مباشر», «مش ضغط وفك ضغط», «كنا بنعمله من اول كلامنا», «كده تعب
وزيادة مهملات».

**Cause:** delivery had moved to a three-file zip on the private page, so every build cost him an
unzip before he could install.

**Fix:** the signed APK goes on a public host first (one file, correct mime type, installs on a tap)
and the private page stays behind it as the durable copy. Every build from now on: direct APK link
first, page second.

---

## 2026-12-08 · "make compression the default" (1.7)

**He said:** «خلى الضغط بعد كده افتراضى ولو مش عاوزه اشيل العلامه او خيار زى الجودات».

**Cause:** not a fault: the compression added in 1.6 was opt-in per download, so he had to remember
to tick it every time.

**Fix:** the last row of every quality list is ticked by default. One tap unticks it for that
download only; the next picker opens ticked again. It is still a per-download choice, not a setting.

---

## 2026-12-08 · "اضغط" — the size question (1.6)

**He answered the size question with one word:** «اضغط». He wanted the app to make downloads smaller
rather than hand him a size chooser.

**Fix:** after a download is saved, the picture is re-encoded at about 55% of its bitrate with the
sound copied. The original is kept until the smaller copy has been read back and found smaller, with
a picture, the sound the original had, and the same length; the notification says which of those
happened, with both sizes. A VP9 source often fails the 15% rule, so «الضغط ما استاهلش» is expected.

---

## 2026-12-06 · earlier rounds (5.22 → 5.27, 1.0 → 1.5)

The causes and the rules they produced are in `LESSONS.md`; the ones a new build must be checked
against, in short:

- the height rule that tested its own write and oscillated every 800 ms (§1, §5);
- writing layout on Facebook's wrappers, which made Facebook switch to its small player (§2);
- a give-up flag (`__fbcBad`) that outlived its cause and disabled a feature for the rest of the page (§3);
- a one-pixel tolerance used as a decision, which undid a good fit (§4);
- a style value written in page px where a rect is in screen px, which put the row 23% too high on a
  zoomed page (§8);
- counters that could not tell "never started" from "finished", and a refusal that looked like a
  download (§9);
- the picker guessing which video was on screen instead of showing him a list with lengths (§9).
