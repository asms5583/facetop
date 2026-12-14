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

## 2. Like, comment, share centred, in the order they have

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

## Tested

- All eight JavaScript harnesses pass with this change: bar-zoom 43/43, fit-oscillation 16/16,
  fit-valve 10/10, reel-height-tick 17/17, reel-size 13/13, restore 33/33, scan ALL PASSED,
  visibility 14/14. They cover the fit machinery this build extends, which is the risky part.
- The app builds: `gradle assembleRelease test`, 100 JVM tests, 0 failures.

## Not tested

No device. Nobody has opened a video page, and nobody has seen the row after centring. The centring
is the piece with the least evidence behind it: the code writes only layout on a row Facebook already
lays out as flex, but what his posts actually look like is not something I can see from here. The
`row[...]` numbers in the next report will say whether it applied.
