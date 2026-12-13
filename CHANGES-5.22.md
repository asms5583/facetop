# FB Clean 5 Side 5.22 (versionCode 24)

Installs over 5.21 in place: same debug key, higher versionCode, settings and login stay.
Everything from 5.21 is unchanged except the reel controls and the report line.

## 1. The three reel buttons disappeared (the 6:23 PM report)

Cause: the app hid its own row on purpose whenever it had relocated Facebook's player row.

- `barTick()` ended with `bar.style.display = moved ? 'none' : 'flex'`. `moved` counts Facebook's own
  `[role="group"][aria-label="Video player"]` rows that the app moves out of the caption.
- Early in a reel that row does not exist yet, so the app's row showed (first screenshot). As soon as
  the reel finished rendering (caption, channel row, "See more"), Facebook's player row appeared, so
  `moved` became non-zero and the app hid its own row - while the relocated Facebook row is itself
  invisible on this layout. Result: no controls at all (second screenshot).

Fixed:
- The app's row is always shown on a reel. Facebook's own row is still moved out of the caption, but
  it no longer decides whether the app's row exists.
- The row is re-attached if Facebook removes it from the page during a re-render, and it hides only
  when there is no reel video or when the video is off screen.

## 2. The row sat at the bottom of the screen instead of under the video

Cause: the row was placed from the `<video>` element's box. On a reel that element is far taller than
the picture it shows (black bands above and below), so `bottom` was the bottom of the screen and the
row was pushed to the clamp at `innerHeight - 64`.

Fixed: the row is placed from the visible picture inside the element (letterbox-aware: element box,
`videoWidth`/`videoHeight`, `object-fit`), then clamped so it never leaves the screen or lands under
the bottom bar.

## 3. Small video (attempt, needs his report)

The reel player is being left at Facebook's small default size because Fit gives up: it computes a
zoom that overflows the width (`fitwhy=too-wide tw=420` on a 360px screen) and then undoes it.

Changed: when the grown player overflows, the app solves for the zoom that actually fits. The
overflowing width is `fixed + player x zoom` (the side buttons do not scale), so it reads the fixed
part and the player width from the live boxes and sets the zoom that lands just inside the screen,
then re-checks. At most two retries, never below 1.2. If the part that cannot scale already fills the
width, or the retries do not settle, it undoes exactly as before, so the worst case is the current
behaviour.

## 4. Report line

`pick[...]` unchanged. `__fbcMeasure` now also reports `pic=` (visible picture box), `of=` (object-fit),
`vg=` (videoWidth x videoHeight), `zh=` (page zoom in effect), `barTop=`, `fbrow=` and `bar=hidden`
when the row is not shown.

## Tested

- Builds clean; APK versionCode 24 / versionName 5.22, same signing key as 5.19-5.21.
- `clean.js` passes a syntax check and a fake-DOM harness for the new placement/visibility rules:
  letterboxed picture, Facebook player row present, picture equal to the element, object-fit cover,
  no video, row detached by a re-render, and the small 144x256 reel (row lands just under it).
- The Fit retry passes a second harness: his measured overflow (420 on a 360px screen) settles in one
  retry at k=1.46, and the cases that cannot be fixed by zoom still undo as before.

## Not tested (needs the phone)

- Nothing was run on an Android phone.
- The refit in item 3 is reasoned and bounded, not proven: only his report line (`fitwhy=`, `pic=`,
  `visible=`) will show whether the reel player actually gets bigger.
