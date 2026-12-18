# FaceTop 1.11.0 (vc76)

Auto refresh, without losing a post. «اعمل اوتو ريفريش اتوماتيك ويفضلوا فى الكاش», and the rule it has
to live with, from before: «ميرجعش لأول الفيد».

## Why it is a click, not a reload

A reload is the only way to make Facebook fetch a whole new feed - and a reload is exactly what throws
the posts away, because the DOM is the cache. So the refresh is Facebook's own **"new posts"** control:
it inserts what arrived above the feed and leaves every post already loaded where it is. Nothing is
fetched twice, nothing is dropped, and the place he was reading stays.

That also answers the older complaint by construction: this can never take him back to the top,
because it never rebuilds the feed.

## When it runs

- Only on the feed (`/` or `/home.php`), never on a reel, a video, a post, a profile or a group.
- Only at the top of it (within 200 px). Clicking the control from deep in the feed is the one case
  that would move him, so it refuses: `auto[not-top]`.
- At most once every five minutes, in the page itself.
- Two triggers behind **one** switch, on by default - «تحديث تلقائي: مرة كل يوم + لما أرجع بعد غياب
  طويل» (`auto`):
  - once a day: the first return to the app after midnight;
  - and on a long return: ten minutes away or more.
- The page is asked by Kotlin on resume, not by a timer: with `noreload` on, the page is never told it
  was away (the visibility events are stopped before it sees them), so a page-side timer would be
  guessing.
- No control on the page means there is nothing new to insert, so nothing happens: `auto[no-pill]`.

## Cost

One `querySelectorAll` over the feed's clickable elements on a resume, at most three tries while
Facebook's own poll brings the control in, and nothing at all in the 800 ms tick. That is the "light"
he asked for: the refresh is a click Facebook would have received from a finger anyway.

## The manual refresh

Stays in the menu («تحديث الصفحة»), and now also in the settings as a button **«تحديث الفيد الآن»**,
which does the hard thing on purpose - a reload - because that is what he is asking for when he presses
it.

## What the report says

- `auto=N` - how many times Kotlin asked the page to refresh.
- `auto[clicked|ok|no-move|no-pill|not-top|not-feed|throttled]` - what the page did with the last ask.
  `no-move` is the important one: the control was clicked and the first post did not change, which is
  what a control that ignores script clicks looks like. If that is what the report says, the next build
  sends a real touch instead.

## Checks

New harness `auto-refresh-harness.js` 12/12: it clicks on the feed at the top; it reports `ok` when the
top post changed and `no-move` when it did not; it refuses deep in the feed (`not-top`), off the feed
(`not-feed`), with no control (`no-pill`), and twice in five minutes (`throttled`); a post whose text
merely mentions new posts is not mistaken for the control; the Arabic label works.

It also caught a real bug before the build: the English label is "New posts", and the first regex was
case-sensitive, so it would never have matched.

Everything else unchanged and passing: `bar-zoom` 53/53, `composer` 10/10, `document-start` 14/14,
`center-row` 33/33, `collect` 25/25, `fit-oscillation` 19/19, `fit-valve` 13/13, `reel-height-tick`
18/18, `reel-size` 13/13, `scan` ALL PASSED, `video-path-caption` 24/24, `visibility` 14/14.
`restore`: 28 passed, 0 failed, harness still does not reach its own exit.

## Not verified on a device

- That Facebook's control answers a script click. The report will say (`auto[no-move]` if not).
- That the control is found on his build at all - his page may word it differently. `auto[no-pill]` on
  a feed that clearly has new posts would say so, and the label list is one regex to extend.
- The daily and the return triggers have not been lived through: they are one call on resume.
