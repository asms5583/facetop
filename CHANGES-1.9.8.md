# FaceTop 1.9.8 (vc72)

His words: «بطئ وبيعمل زوم» and «فيه لخبطة» - slow, it zooms on its own, and the layout feels messy.

## The zoom

He narrowed it himself: «لما ادوس على المنشور او الصورة» - tapping a post or a photo zoomed the page.
That is Chromium's **double-tap zoom**, not our page zoom (ours is a fixed 75% he chose).

- `touch-action: manipulation` is now written on `html` and `body`. It allows panning and pinching and
  nothing else, so a tap - or a slow double tap - stays a tap. Pinch is kept, as he asked.
- `text-size-adjust: none` stops Chrome's font autosizing, which re-inflates text on wide blocks and is
  the other half of "it zooms by itself".
- Both are written in the same injected stylesheet as the dark and bold rules, so nothing else changes.

## The speed

Two passes were doing more work than they needed on the feed:

- **The ad/suggestion scan** read `textContent` of every post in the document on every mutation batch.
  That read walks the whole subtree and it is the expensive part of the pass. A post the observer has
  already reported off screen is now not read at all - it is looked at the moment it scrolls in, because
  the observer asks for a scan when it does.
- **The row-centring pass** asked the document for every `[role="article"]` on every pass and then walked
  them, including the comments: a comment is an article inside an article. It now caches the list for
  twelve seconds and skips anything nested inside another article.

Report: `tick[<ms>] scan[reads=<n> ms=<ms>]` - the two numbers that say whether this helped.

## Not fixed, and not guessed at

«فيه لخبطة» - the layout feeling messy. One candidate is in his own settings rather than in the code: his
text zoom is **188%** while the page zoom is **75%**, so text is nearly twice its size inside a layout
scaled to three quarters. Facebook's layout does not accommodate that, and text overflowing its boxes is
exactly what "لخبطة" looks like. That is a setting, not a bug, so it is not changed here - it is in the
report for him to decide.

## Tested

`assembleRelease test`: BUILD SUCCESSFUL, 104 JVM tests, 0 failures. Harnesses: bar-zoom 46/46,
center-row 33/33, collect 25/25, fit-oscillation 19/19, fit-valve 13/13, reel-height-tick 18/18,
reel-size 13/13, restore 34/34, scan ALL PASSED, video-path-caption 24/24, visibility 14/14.

## Not tested

No device: whether a tap still zooms is his to confirm - the CSS is the standard way to stop it, but his
WebView build is the only authority. The scan and row numbers appear in his next report.
