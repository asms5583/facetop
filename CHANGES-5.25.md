# FB Clean 5 Side 5.25 (versionCode 27)

Installs over 5.24 in place: same package, same signing key, settings and login stay.

5.25 changes how big the reel player is when a reel is opened from the feed. Nothing else was
touched: hiding, the download path, the reel button row's position, and his page-zoom setting are
exactly as they were in 5.24. `clean.js` only (plus the version numbers and the report prefix).

## What his 5.24 line showed

`page[path=other inner=360x735 dpr=3 fit=1 pz=77 ...] capN=0 fitwhy=none visible=360x385
pic=72,287,217x385 of=contain vg=360x640 zh=0.77 barTop=- fbrow=0 chain=video:0,287,360x385`

- The player box is 360x385 and already spans the full width. The video is 360x640 (9:16), so
  `object-fit: contain` fits it by height: 385 x (360/640) = 217 wide, 72 px of black on each side.
- The 385 comes from his page zoom: Facebook lays the player out at 500 px and `pz=77` (`zh=0.77`)
  shrinks it to 385.
- The reel code never ran: `path=other`, `fitwhy=none` (it never even tried), `capN=0`, `barTop=-`.
  Every reel feature was gated on `^/(reel|reels)(/|$)` and he opened this reel from the feed, where
  the path is not a reel path.

## The two edits

1. **Reel player predicate.** `onFullscreenVideo()` treats the player as a reel player when the main
   visible video is portrait, its box spans at least 90% of the width and at least 30% of the height,
   and it sits in a fixed layer (or outside any `[role="article"]`). `isReel()` is
   `onReelPath() || onFullscreenVideo()`, and the button row, the caption lift and the reel text size
   now use it. A portrait video in the scrolling feed is still not treated as a reel.
2. **Height rule.** `reelHeight()` runs in the shared 800 ms tick. When the player box is letterboxed
   (`rect.height < innerWidth * vg.h / vg.w`) it sets the box height to
   `min(innerWidth * vg.h / vg.w, innerHeight - 96)`, written in layout px (divided by the page zoom,
   otherwise the box comes out 23% short), on the video and on the same-width ancestors, using the
   existing grow/restore pattern with an undo (`__fbcH`). `object-fit` stays `contain`, so nothing is
   cropped. It steps aside when the old width-based fit has already applied, and it is undone when
   the player leaves or is already tall enough.
3. One protective tweak in the same file: the caption lift is clamped so a taller player cannot push
   the caption off the bottom of the screen.

The report line gained `ovl=` (1 when the new predicate matched) and `fitwhy=` now reads
`height-fill 639px zh=0.77` when the rule fired, so his next line says which path was taken.

## Tested

- `assembleDebug` clean at versionCode 27 / versionName 5.25, signed with the committed key.
- 13 checks of the new block against stubs in Node (`tools/reel-size-harness.js`), cut out of the real
  `clean.js`: the 9:16 target clamps to 639 on a 360x735 screen, a 16:9 video keeps its own height,
  the layout-px division is 830 for zh=0.77 (and skipping it would give 492), his overlay counts as a
  reel player, a portrait post inside an article does not, landscape/short/half-width videos do not,
  a reel URL still does, the picture he sees (217) matches contain at 385, and after the fix it is 359.
- 10 existing video-selection unit tests and the 11 position-memory checks still pass.
- Packaged `clean.js` byte-identical to source.

## Not tested

- Nothing on a real phone. The two unknowns are whether that overlay really sits in a fixed layer (or
  outside an article) on his account, and whether Facebook's player accepts a height set on it and
  its wrappers without fighting back on the next re-render.
- What he should send back to confirm: the 📋 report from the same reel overlay. Expected `ovl=1`,
  `fitwhy=height-fill 639px zh=0.77`, `pic=` about 359x639 instead of 217x385, and `capN` above 0 if
  a caption is on screen.
