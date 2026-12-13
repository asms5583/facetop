# FB Clean 5 Side 5.26 (versionCode 28)

Installs over 5.25 in place: same package, same signing key, settings and login stay.

5.26 fixes the 5.25 regression. The reel-size rule is still there, but it now writes once and then
leaves the player alone. Worst case is exactly 5.24's geometry, never a loop. Nothing else changed:
hiding, the download path, the position memory, the dark window, the safe intents and his page-zoom
setting are as they were. `clean.js` only, plus the version numbers and the report prefix.

## What went wrong in 5.25

His phone showed a tiny flickering player (~110 px wide, like/comment/share beside it, up/down
arrows) and the audio cut out.

1. **It applied and undid itself on alternate ticks.** The "already tall enough" test was
   `if (r.height >= target - 4) undo`. Once the rule had applied its own height the box measured
   exactly the target, so the next 800 ms tick undid it, and the tick after re-applied it. A tick
   simulation against the real function shows apply, restore, apply, restore: a large layout jump
   every 800 ms. That is the flicker, and the likely cause of the audio: each restore hands the
   element back to Facebook, which re-lays-out and re-renders the player, and a re-laid-out media
   element drops its sound for a moment.
2. **It wrote height on Facebook's wrappers.** The rule forced the height of up to six same-width
   ancestors with `!important`. Those are Facebook's flex containers; forcing their height makes
   Facebook recompute its player layout and fall back to its compact variant - a small video with the
   action rail beside it, which is exactly what his recording shows.
3. **The main video could change between ticks**, so a height could be applied to one element and
   undone on another, adding churn.

## What his 5.25 report added

`path=reel ovl=0 vg=360x360 zh=1 ... fitwhy=height-fill 360px visible=144x144 pic=72,267,144x144
... chain=video:72,267,144x144 > ... > div:72,72,216x647 > div:0,56,360x679`

- A different page from the one this rule was written for: a real reel page (not the overlay), a
  square video, no page zoom. The rule had no width or orientation check, so it fired there too and
  wrote `height: 360px` onto a 144-wide video, which cannot widen a picture.
- While the video was taller than its wrappers, `fitReels` could no longer find the player box
  (`b.height >= r.height` failed), so it set `__fbcBad` with `fitwhy=nobox` and the width fit - the
  one feature that could have widened the player - was switched off for that video. Facebook's own
  compact layout (144 video + 72 action rail in a 216 column) then stayed.
- The text zoom he saw (50 while 155 at load) is the app's reel text size (`rtext` = 50 in his
  prefs, set long before 5.25 - his own 5.20 report shows the same pair on a reel page). What 5.25
  changed is that the new predicate turned reel mode on for the overlay too, so that session went
  from 155 to 50.

## What 5.26 does

- The height is written **once**, on the **video element only**, and then left alone. There is no
  "already fine, so undo" path any more: while the height is ours it is never removed.
- It is undone only when the player is left (not a reel any more, fullscreen) or when another video
  becomes the main one.
- It enters only on a clear letterbox: the box must be under 80% of the target, so measurement noise
  cannot flip the decision.
- If Facebook puts its own height back, there is **one** retry. If it comes back again, the video is
  marked (`__fbcNoH`) and the rule never touches it again, which leaves exactly 5.24's geometry. The
  report line then reads `fitwhy=height-giveup`.
- It only runs where it can work: the video's own box must span at least 85% of the screen width and
  the video must be portrait. On Facebook's compact player (144 of 360) it does nothing at all.
- It never runs on a real reel page (`onReelPath()`), where the width fit is the right tool - running
  it there is what poisoned `__fbcBad` and left the player small.
- Text size follows the real reel path only, so the overlay keeps his normal text size, as in 5.24.

## Tested

- **New multi-tick harness** (`tools/reel-height-tick-harness.js`, cut out of the real `clean.js`,
  fake player that reacts to the height written): 17/17 pass. Against 5.25's own `clean.js` the same
  harness gives 8/17, including his exact case (a 144-wide square video written `height: 360px` and
  restored four times over eight ticks) and the reel-page case. The height is written once and nothing
  more over 8 ticks; the box stays at 639; no restore while the height is ours; one retry after a
  Facebook reset, then a give-up that restores 385 and is recorded; **no write on the wrapper**; a
  tall player is never touched; leaving restores once; another video becoming main restores the old
  one and sizes the new one once. The same harness fails on 5.25's code (apply/restore on every
  tick), which is the check that was missing.
- The earlier 13 checks of the predicate and the height arithmetic still pass, and the 11
  position-memory checks still pass.
- `assembleDebug` clean at versionCode 28 / versionName 5.26, signed with the committed key;
  packaged `clean.js` byte-identical to source.

## Not tested

- Nothing on a real phone. What is still unknown is whether Facebook accepts a height on the video
  element at all; if it does not, the rule now gives up quietly after one retry and he is back to
  5.24's picture size instead of a loop.
- What to look for in his next 📋 report from the same overlay: `ovl=1`, `fitwhy=height-fill 639px
  zh=0.77` (working) or `fitwhy=height-giveup` (Facebook refused; size is 5.24's again), and no
  flicker either way.
