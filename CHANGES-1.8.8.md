# FaceTop 1.8.8 (vc62) — the video page, and like/comment/share centred

Built on the `v1.8.7` tag. Nothing from 1.8.7 changed except what is written here.

## 1. The video playback page

A video he opens has its own page (`/videos/…`, `/watch/…`, `/video.php`). Until now **no rule ran
there at all**: the width fit and the caption lift were both gated on the reels path, and the page
zoom was applied to it like any other page.

- `onVideoPage()` - a video path that is not the reels player.
- `pageZoom()` no longer zooms that page. The page zoom shrinks the player with everything else,
  which is half of "the video is small there".
- `fitReels()` now runs on it, with the same guards it has for reels (per-page apply/refusal
  counters, per-element flags, tolerances, one refit per element). Its landscape guard still skips
  landscape pictures, so it only widens a portrait video that Facebook left narrow.
- `capTick()` now lifts the caption on that page too. On a page whose caption already sits below the
  player the walker finds no overlapping text and nothing moves.

## 2. Landscape videos on the reel path

His 1:43 report from a reel: `vg=1280x720 pic=72,260,144x81 inner=360x735 fitwhy=landscape`. A
1280x720 video was being shown 144x81 on a 360-wide screen, because the width fit refused every
landscape picture. That refusal was there for a real reason - the 8 December profile video that
already filled the width, where the zoom only grew the box past the screen and could not converge -
but it refused the opposite case too.

Now the refusal applies only to a landscape picture that already fills the width
(`r.width >= innerWidth * 0.9`). A landscape picture that spans nothing gets the same width fit as a
portrait reel, with every existing guard kept: the per-page apply/refusal counters, the per-element
flags, the tolerances, and one refit per element.

On top of that, a landscape fit is allowed **once per page** (`landscapeDone`): Facebook rebuilds its
player on that page, and a second landscape fit on the fresh element is exactly the zoom-in-zoom-out
loop he filmed on 8 December. A rebuilt landscape player is marked `landscape-once` and left alone.

How wide it gets is not guessed: the fit takes the room that is left after the player's siblings -
on a reel-detail page that is the like/comment/share rail, which does not scale - and then the
overflow valve corrects once if it still overflows. On his page the rail takes about 144 px of the
360, so the picture lands near 205 px wide rather than the full 360: the rail sits beside the player,
and widening past it would put the picture underneath the rail.

## 3. Like, comment, share centred, in the order they have

`centerRows()` runs every fourth tick (3.2 s), looks only at posts near the screen (at most eight),
finds the row that holds the three buttons, and - only if Facebook already lays it out as a flex
line - sets `justify-content:center` and gives its cells equal share (`flex:1 1 0`, `min-width:0`).

- The buttons are **never moved in the page**, so their order cannot change. Only the row's layout is
  written.
- A row that is not a flex line is left alone: forcing one would rebuild Facebook's layout to no
  purpose.
- One pass per post (`article.__fbcRow`); a rebuilt row is picked up on a later pass.
- The report gains `vpage=` and `row[f= s= w=]` - rows found, rows changed, and the last reason
  (`ok`, `missing`, `norow`, `notflex:<display>`), so the next report says whether the row was even
  recognised.

## 4. Review fixes (made before this build was cut, no version bump)

- **The video path ends at the word.** `fbcVideoPath()` matched `/watch`, `/video`, `/reel` as a prefix,
  so a page or profile called `/videogames`, `/watchdogs.eg` or `/reelstudio` counted as a video. Until
  1.8.8 only the strip asked that; `onVideoPage()` made the same answer switch off the page zoom and
  start the width fit, so such a page lost his zoom and had its videos resized. Now the path must end
  there (`/watch`, `/watch/`, `/videos/…`, `/video.php`, `/reel/…` all still match).
  `tools/video-path-caption-harness.js` covers it, and fails on the 1.8.8 file.
- **The caption lift is written in page px.** `capTick()` measured the video and the caption in screen px
  (rects) and wrote the result straight into `translateY(...)`. The overlay video that opens over the feed
  keeps his page zoom (`pageZoom()` clears it only on reel and video paths), so at pz 77 a lift of 285
  rendered as 219 and the caption stayed on the picture. It is now divided by the zoom at the moment of
  writing, like `barTick` and `reelHeight` (LESSONS.md 8); at zoom 1 the value is exactly what it was.
  `capLift()` is cut out of the file by the same harness (24/24).
- **The lift follows the player.** The lift is written once per caption (`__fbcCap`), but the width fit
  can grow the player on a later tick, the overflow valve can refit it, and Facebook can swap in a
  rendition - after which the caption sits back on part of the picture. The height the lift was written
  for is now remembered (`__fbcCapH`) and the caption is re-lifted only when the video's height has moved
  by more than 8 px, so a steady tick still writes nothing.

## Tested

- All nine JavaScript harnesses pass with this change: bar-zoom 50/50, center-row 15/15, video-path-caption 24/24,
  fit-oscillation 19/19 (three
  new cases for the landscape rule: fitted once when it spans nothing, never again after a rebuild,
  never when it already fills the width),
  fit-valve 10/10, reel-height-tick 17/17, reel-size 13/13, restore 34/34, scan ALL PASSED,
  visibility 14/14. They cover the fit machinery this build extends, which is the risky part.
- The app builds: `gradle assembleRelease test`, 100 JVM tests, 0 failures.

## Not tested

No device. Nobody has opened a video page, and nobody has seen the row after centring. The centring
is the piece with the least evidence behind it: the code writes only layout on a row Facebook already
lays out as flex, but what his posts actually look like is not something I can see from here. The
`row[...]` numbers in the next report will say whether it applied.

## Speed and liveness

His acceptance bar is the original app: fast, no black, and the post never lost. These changes work that
bar from the tick and the resume path.

- **One video measurement per tick, not three.** `mainVideo()` walks every `<video>` on the page and reads
  its rect, which forces layout. Inside one 800 ms tick three callers ask it the same question -
  `reelHeight()`, `isReel()` (through `onFullscreenVideo`) and `capTick()`. The answer is now kept for
  400 ms, so a tick measures once. On a feed with several videos in memory this is the tick's most
  expensive part, and it was being paid two or three times.
- **`centerRows()` stops measuring posts it has already done.** The pass ran every 3.2 s, measured up to
  eight posts with `getBoundingClientRect()`, and then found they were all already centred. A post that
  has been centred (`__fbcRow`) or that the observer has reported off screen (`__fbcVis === false`) is now
  skipped before any measurement, so a steady tick costs no layout at all.
- **`harvest.js` is injected once per page.** It was evaluated at `onPageStarted` and again at
  `onPageFinished`. At `onPageStarted` the document is empty, so there was nothing to read and the script
  was parsed for nothing.
- **JavaScript timers are resumed explicitly on return.** `onPause` pauses this WebView's timers;
  `onResume` is meant to resume them, and when it does not the page keeps its timers dead - the page that
  sits there stale until he refreshes. `resumeTimers()` is the explicit call, and it costs nothing when
  the timers are already running.
- **The resume restore no longer skips itself on the feed.** It refused to run whenever any video was
  visible on screen, and the feed is full of videos, so his reports read `restore=resume/skipped` - the
  restore almost never ran where Facebook actually drops him back to the top. A video merely visible in
  the feed no longer blocks it; a video he opened, playing in a fixed layer over the screen, still does.
- **The dead-page probe waits 3 s instead of 1.5 s.** A reload he did not ask for is now the failure
  mode he complained about, so a phone busy with a big page and a garbage collection must not be mistaken
  for a dead one.

## What still reloads or freezes the page

Nothing in FaceTop reloads on resume. The paths that can still reload, all of them conditional:
`onRenderProcessGone` (Android killed the renderer - the page must be rebuilt), the error panel if it is
on screen when he returns, the dead-page probe when JavaScript does not answer within 3 s, and a settings
or menu reload he asks for. Android can also kill the whole app in the background under memory pressure;
that reload is Android's and no app can prevent it.

## The strip: inside the video only

He answered the pill question with «جوه الفيديو»: the strip stays, but only inside a video he has opened,
never in the feed.

- **Placement is the picture's own bottom edge.** The strip used to go in the black gutter beside the
  picture, or under it, depending on what fitted. It now sits inside the picture, 10 px in from its left
  edge, with its bottom 10 px above the picture's bottom edge - where a player's controls sit, and clear
  of the caption and the comment row below.
- **A landscape player gets the strip turned on its side.** A short picture cannot hold a 190 px tall
  strip, and the sideways shape (190 x 66) is the shape a player's controls have anyway. It is used only
  when the upright strip does not fit and the sideways one does. A picture too small for either keeps the
  strip's bottom on the picture's bottom edge and lets its top go above the picture, rather than spill
  into the caption.
- **The feed gets no strip at all.** The feed veto was already absolute; on the home page the strip now
  also needs a fixed layer over the page that takes at least 80% of the width and 45% of the height -
  the overlay player - so a feed card in a fixed wrapper cannot qualify.

## The ⋯ button

«ابعده» - lifted off the comment bar. It was 14 dp from the bottom edge, inside Facebook's comment
composer row, which is why it was in the way. It is now 120 dp up: the composer is about 56 dp and the
like/comment/share row above it about 48 dp, so 120 dp clears both and still reads as a separate control
in the same bottom-left corner. Same size (44 dp), same menu, same actions.

## The like / comment / share row

«لا خليهم بنفس القرب» with «عاوز اقدر ادوس عليهم واوصلهم بيد واحدة»: the three buttons stay a compact
group in the middle, every one within one-thumb reach, none pushed to the edges, none resized.

- The group is moved as a unit: an automatic margin on each end (`margin-left:auto` on the first cell,
  `margin-right:auto` on the last) absorbs the free space and splits it equally on both sides. Nothing
  stretches, no gap changes, no button changes width.
- The blue «إرسال رسالة» pill is left at the right edge. If it is a cell of the same row it keeps its own
  width (`flex:0 0 auto`) and the right auto margin sits before it, so the free space on that side is
  spent left of the pill, not on it. The report now carries `x=` - the number of extra cells the row has
  - so the next run says whether the pill is in that row at all.
- This replaces 1.8.8's first attempt, which set `flex:1 1 0` on every cell: that spread the three
  across the full width and pulled the pill in with them.
