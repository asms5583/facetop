# FaceTop 1.13.2 (vc82)

«زر القايمة مع الرجوع بيخرج مع الصفحة» ... «او نرجعه ٣ نقط تانى فى الجنب الشمال مثلا».

## 1. The button: three dots, left edge, fixed

- Always visible, on the left edge, level with the middle of the screen (`START | CENTER_VERTICAL`,
  44 dp, 6 dp from the edge). It is the app's own door and it is always there.
- **It does not move.** The lift above Facebook's comment bar is gone: `placeMenu` is a no-op now, so
  nothing the page docks at the bottom can move it. That is what «مش بيتحرك مع الصفحة» asked for.
- The 1.12.1 rule that hid it outside a video is reverted. `FBC.player` still reports the page's route
  and strip state, but only into the report (`fab[...]`) - it no longer touches the screen.

## 2. Back

- **A menu that is open takes the Back press and closes itself** - explicitly, in `onBackPressed`, not
  only by the dialog's own cancel behaviour: `menuDlg` is tracked, so Back while the menu is open does
  nothing else - no page back, no leaving the app.
- With the menu closed, Back behaves exactly as before: it steps back through the page, and on the feed
  the first press asks and the second one leaves («اضغط رجوع تاني للخروج من التطبيق»). The 1.12.1
  change that made Back open the menu on the feed is reverted.

## Checks

Unit tests 122, 0 failures; every harness unchanged and passing (`auto-scroll` 24/24, `bar-zoom` 59/59,
`auto-refresh` 12/12, `center-row` 33/33, `collect` 25/25, `composer` 10/10, `document-start` 14/14,
`fit-oscillation` 22/22, `fit-valve` 16/16, `player-button` 7/7, `reel-height-tick` 18/18,
`reel-size` 14/14, `scan` ALL PASSED, `video-path-caption` 24/24, `visibility` 14/14; `restore` 28/0).

## Not verified on a device

- Where exactly 44 dp on the left edge sits against Facebook's own layout, and whether his thumb finds
  it there. The position is one constant to move.
- That Back closes the menu and does nothing else: the guard is in the code, not lived through.
