# FB Clean 5 Side 5.27 (versionCode 29)

Installs over 5.26 in place: same package, same signing key, settings and login stay.

5.27 changes one thing: three tolerance constants in the reel width fit's safety valve, so a player
that ends up a pixel or two over the screen is centred instead of being thrown away. Nothing else
changed: the height rule, hiding, the download path, the position memory, the dark window, the safe
intents, the text zoom and his page-zoom setting are as they were. `clean.js` only, plus the version
numbers and the report prefix.

## What his 5.26 report showed

On his reel page the width fit ran and widened the player from 144 to about 278, then the safety
valve measured the grown box and undid the whole thing:

    capN=1 fitwhy=too-wide tw=357 ... visible=144x256

Arithmetic from his numbers (video 144x256, pk the 144-wide child, a 216-wide box, a 72 rail, page
360x735):

- first fit: `k = min((360*0.97 - 72)/144, (735*0.9)/256, 2.6) = 1.93`, so pk became about
  278x494. The widening worked.
- the valve fired because Facebook had not re-centred the grown box: it still started at ~72, so the
  right edge landed at ~429, past the screen. That part is correct: the box was in the wrong place.
- the shift that exists for exactly that case was gated `tw <= innerWidth - 4`, and 357 <= 356 is
  false by one pixel. So the shift was skipped.
- the refit branch then solved for a smaller zoom: `k2 = (360 - 6 - 72)/144 = 1.96`. A 1-pixel
  overflow can never be refit away, because k2 comes out slightly larger than k, not smaller, and
  the retry needs `k2 < k - 0.02`. So it declined and undid the fit, marking the video
  `__fbcBad`, which also stops it being retried on that page.

The result was his visible 144-wide player, and the 3 seconds of movement he described: fit applied,
valve fired, refit declined, undo.

## The fix: three constants, no new mechanism

In `fitReels`, the safety valve only:

1. outer valve: `re > innerWidth - 2` becomes `re > innerWidth`
2. left guard: `lb.left < 2` becomes `lb.left < 0`
3. shift gate: `tw <= innerWidth - 4` becomes `tw <= innerWidth - 2`

The third one alone is not enough. Once the box is centred, a 357-wide player sits at left 1.5, and
the old `lb.left < 2` and `re > innerWidth - 2` tests would fire the valve again on every tick and
end up undoing anyway. All three move together.

For his case: the valve now shifts the box by -70, the player sits at left 2 with its right edge at
359 on a 360 screen, and no further valve fires. He should see roughly 278x494 instead of 144x256.

A player that is really too wide still goes through the same refit-then-undo path unchanged: the
refit is only tried when it can actually help, and the `tries` cap of two still stops any loop.

## Harnesses

- new `tools/fit-valve-harness.js` (10/10): cuts `fitReels`/`undoFit`/`rightEdge` out of the real
  `clean.js` and drives a small model of his player. His exact 357-of-360 case must keep its fit and
  be centred, must stay put over 20 further ticks with no writes and no undo, a 649-wide player must
  still be undone with `too-wide`, and an already centred player must get no writes at all.
  Run against 5.26's `clean.js` the same harness reproduces his bug: `too-wide tw=357`, undone
  (4/10).
- `tools/reel-height-tick-harness.js` 17/17, `tools/reel-size-harness.js` 13/13,
  `tools/restore-harness.js` 11/11.

## The 3 seconds

His "لخبطة ٣ ثوانى وبعدين بقى تمام" is the sequence above: applied, valve, refit, undo. With the
constants the undo does not happen, so that sequence is gone. What remains is at most one
reposition on the first tick after the fit (the player grows and is then slid into the centre), which
is a single layout change rather than a grow-then-shrink. Not measured on a phone; the harness shows
no further writes after the first shift.

## What is untested on a device

Everything on a real phone. The valve harness proves the decision logic against a model of his
numbers, not against Facebook's live layout. If Facebook re-centres or resets the box on its own, the
valve runs again and the `tries` cap stops it at two, so the worst case is still his current 144
rather than a loop.
