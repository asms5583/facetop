# FaceTop 1.13.1 (vc81)

His first run of the batch collector: «بس مش عارف يعمل اسكرول», and the two screenshots behind it.

## 1. It was scrolling the wrong thing

`window.scrollBy` is the obvious call and on Facebook's desktop layout it is usually the wrong one: the
page is a fixed-height shell with its own scroller inside it. So a step now walks a ladder and keeps the
first rung that really moved something:

1. the window;
2. the nearest scrollable ancestor of the middle of the screen (`scrollHeight > clientHeight + 40`);
3. `scrollIntoView({block:'end'})` on the last post in view;
4. a `WheelEvent` over that ancestor, for scrollers that listen for it.

The rung that worked is remembered and tried first next time, and every attempt is measured: a scroll
counts only if the position moved by 4 px or more.

## 2. It says what it is doing

- Every step reports to the dialog: the rung (`window` / `container` / `into` / `wheel`), whether that
  step moved at all (`+` or `-`), how much the document has grown (`h+120`), and the step number.
- Three steps with nothing moving ends the run with `noscroll` and a message that names everything it
  tried - instead of sitting there silent for two minutes.

## 3. The page it opens

The 1.13.0 dialog came up with `https://www.facebook.com/` in it, and pressing ابدأ reloaded Facebook's
home page - the black splash with the logo he photographed.

- The URL is now read **from the page itself** (`location.href`), not from `web.url`, which is the last
  committed URL and can lag behind an in-page navigation.
- The dialog shows the page he is on, as a diagnostic line.
- **If he is already on that page, nothing is reloaded.** The run starts on the document that is open,
  with his session exactly as it is; a navigation only happens when the link in the field is a different
  page. That is what produced the splash screen: a reload of the page he was already on.
- A bare home URL is refused with «افتح الصفحة الأول» instead of starting a run that can collect
  nothing (`CollectJob.usableUrl`).
- A logged-out page is detected (`/login`, `/checkpoint`, or a login form with no feed) and stops the
  run with «التطبيق مش مسجل دخول فيها» instead of scrolling a login screen.

## Checks

- `auto-scroll` **24/24**: the ladder (window, container, intoView, and the `noscroll` ending with
  everything named), the step line's format, the feed and no-post refusals, the challenge stops, the
  login wall at the door and in the middle of a run, the post links.
- Unit tests **122** (3 new: a bare home URL is not worth opening, and a login wall stops the run).
- Everything else unchanged and passing: `auto-refresh` 12/12, `bar-zoom` 59/59, `center-row` 33/33,
  `collect` 25/25, `composer` 10/10, `document-start` 14/14, `fit-oscillation` 22/22, `fit-valve`
  16/16, `player-button` 7/7, `reel-height-tick` 18/18, `reel-size` 14/14, `scan` ALL PASSED,
  `video-path-caption` 24/24, `visibility` 14/14. `restore`: 28 passed, 0 failed, harness still does
  not reach its own exit.

## Not verified on a device

- **The scroll itself on his phone.** The ladder is tested against a fake page for each rung; whether
  Facebook's shell is caught by rung 2 is exactly what his next run will say. The dialog now names the
  rung, so one screenshot answers it.
- Whether the page he opens is the page he meant: the dialog shows the URL before anything happens.
- The rest of the run (opening posts, reading comments) still has never run against a live post.
