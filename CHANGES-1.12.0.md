# FaceTop 1.12.0 (vc77)

His three priorities for this build, in his order: the floating buttons, the wrong zoom, and speed.

## 1. The floating buttons: one more of ours, gone

«الازار الغبية العايمة ... لسه بتظهر في مكان مش المفروض».

1.10.0 stopped our own strip appearing anywhere but a video player. What was left was not ours: since
1.8 the tick also **moved Facebook's own player row** to a fixed position on top of the video. A fixed
element stays fixed - after the video scrolled away or the page changed, that row was still pinned over
whatever was underneath it. That is the "still in the wrong place" he was seeing.

- The move is deleted. Facebook's player row stays where Facebook put it. Our strip is the only control
  of ours on a player, and it is only there when a video he opened is on screen.
- It was also the most expensive thing the tick did on a player: up to ten style writes and four to
  eight forced layouts every 800 ms. Both go with it.

## 2. The wrong zoom

- **Double-tap zoom is now refused by the app, not only by CSS.** `touch-action: manipulation` in the
  page (1.9.8) asks for this, and it was not enough: Chromium's double-tap zoom is a WebView feature
  decided on the second finger-down, before any page style is consulted. `FbWebView` drops that second
  tap: one finger, within 280 ms and 40 px of the previous tap's up. Single taps, drags, flings and
  pinches are untouched - pinch stays, because he asked for it.
- The rule is a pure function (`DoubleTap.isSecondTap`) with seven unit tests: the edge of the window,
  a tap elsewhere, just inside and just outside the slop, the first tap of all, and a clock that went
  backwards.
- The report counts refusals: `tap[swallow=N]`.

**The zoom combination.** His 188% text with 75% page is the other half of "it looks wrong": the page
zoom shrinks everything - buttons, images, spacing - by a quarter, while the text is inflated to nearly
double, so nothing sits at its natural size. The combination closest to the normal Facebook app is
**page zoom 100% and text zoom 100%**, with the size coming from the layout rather than from a
magnifier. If the text then reads too small to him on this screen, the next step up is text 125-150%
with page zoom left at 100% - never page zoom below 100%, because that is what makes it look like a
shrunken page instead of an app. Nothing was changed in his settings: it is his to choose.

## 3. Speed

- The player-row move is gone (above): that is the largest single cut in the tick.
- `chromeTick` - the `elementFromPoint` that decides where the app's ⋯ button sits - ran every 6.4 s
  and forces a layout each time. What is docked at the bottom changes when a thread opens, not every
  six seconds: it now runs every 19 s.
- What is left is the page itself. The desktop Facebook page is heavy; the next real step towards
  "Lite" is serving the feed from the mobile site, which is a different page with different markup and
  would mean rewriting the rules - a project of its own, not a patch. Not started.

## Checks

Unit tests 111 (7 new for `DoubleTap`), 0 failures. Harnesses: `bar-zoom` 53/53 (the moved-row case is
now the opposite: the row must not be touched), `auto-refresh` 12/12, `composer` 10/10,
`document-start` 14/14, `center-row` 33/33, `collect` 25/25, `fit-oscillation` 19/19, `fit-valve`
13/13, `reel-height-tick` 18/18, `reel-size` 13/13, `scan` ALL PASSED, `video-path-caption` 24/24,
`visibility` 14/14. `restore`: 28 passed, 0 failed, harness still does not reach its own exit.

## Not verified on a device

- That the double-tap zoom is gone: the rule is tested, the wiring is not. `tap[swallow=N]` in the
  report says whether taps are being refused at all; N staying 0 while he still sees a zoom means the
  zoom is coming from somewhere else and the report will be the evidence.
- That no floating row is left anywhere: the only one we were creating is deleted, but Facebook's own
  overlays are not ours to remove.
- Speed: `tick[ms]` before and after is the measurement, and it is his to send.
