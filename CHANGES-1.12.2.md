# FaceTop 1.12.2 (vc79)

Two reports from 19 December: the corner button appearing when he swipes from the side, and the page
zoom jumping the moment a video opens.

## 1. The button appeared on a side swipe

His words: «بسحب من الجنب بيظهر». The button itself had one source only - `FBC.player` - so the strip
was genuinely turning on for a moment while the page moved, and the button stayed behind.

- **Two ticks before it shows.** `playerSet` no longer reports the first time the strip appears; the
  answer has to hold for two ticks (1.6 s). A strip that flashes on during a gesture or a route change
  reports nothing. Hiding is immediate, not two ticks later.
- **Hidden on every navigation.** `onPageStarted` sets the button to `GONE`, so a button shown on the
  page before can never survive into the next document; the page reports again when it has a player.
- **The reason is written down.** The bridge is now `player(on, why)`, where `why` is the page's route
  and strip state. It goes into the log (`fab-on <why>`) and the report (`fab[on:video/inside]`,
  `fab[nav]`), so if it ever shows where it should not, the report says which page and which gate.
- New harness `player-button` 7/7: a one-tick flash never shows it, a player that holds shows it once,
  closing hides it at once, repeated flashes (a feed full of videos while scrolling) never show it, a
  page with no player never reports one.

## 2. The zoom jumped inside a video

The cause was one line: `pageZoom()` cleared `documentElement.style.zoom` on a reel or video page, so
the whole page jumped from 75% to 100% the moment a video opened and back again when it closed. The
reels text size switched the same way.

- **The zoom is now the same on every page.** `pageZoom()` no longer has a reel/video exception, and
  `FBC.reel` no longer changes `textZoom` (the reels slider stays in the settings for the day he wants
  it back; the text gesture now changes the one size that is in use).
- **The player still fills the width.** That was the job the old exception was doing, and `fitReels`
  already does it - it works in screen px, so it converges at any zoom.
- **Two real bugs fell out of testing it at 75%**, both of which would have shown up the moment the
  zoom stayed on a video page:
  - the growth cap was a flat `2.6` on the child zoom, which is a third too small when the page is at
    75% - a picture that should fill the width was refused. The cap is now `2.6 / pageZoom`, the same
    size on screen.
  - the centring shift was computed in screen px and written as a transform (page px) without dividing
    by the page zoom, so on a zoomed page the player would have stayed off centre until the valve gave
    up on it. It divides now.

### Tested at 75%, as asked

- `fit-valve` 16/16, with a new case: a fresh player on a 75% page must reach the screen width
  (measured 349 of 360) and must not be undone.
- `fit-oscillation` 22/22, with a new case: on a 75% page the fit reaches 349, then stops writing, and
  stays inside the screen - no zoom in, zoom out, zoom in again.
- `reel-size` 14/14, with a new case: the box height written in page px at 75%.

## Everything else

`bar-zoom` 59/59, `auto-refresh` 12/12, `composer` 10/10, `document-start` 14/14, `center-row` 33/33,
`collect` 25/25, `player-button` 7/7, `reel-height-tick` 18/18, `scan` ALL PASSED,
`video-path-caption` 24/24, `visibility` 14/14. `restore`: 28 passed, 0 failed, still does not reach
its own exit. Unit tests 111, 0 failures.

## Not verified on a device

- That the button no longer appears on a side swipe. The rule is tested; the gesture is his to try. If
  it still appears, the report's `fab[...]` line names the route and gate that did it.
- That a video page now looks the same as the feed at 75% - no jump - and that the player still fills
  the width. The fit is measured in the harness at 75%, not on his screen.
- The reels text size no longer applies; if he wants it back it is one line.
