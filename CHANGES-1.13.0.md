# FaceTop 1.13.0 (vc80)

The batch comment collector: he gives the page once, the app opens it, scrolls it slowly, opens the
first few posts and reads their comments - and hands back one raw CSV.

«لو متاح اعمل اسكرول» ... «فيس توب يفتح البوستات بنفسه ... بحد أقصى 3-5 بوستات في المرة، وببطء
وبوقفات» ... «عدد بسيط في أوقات عشوائية».

## The run

New menu entry **«اجمع تعليقات صفحة (سكرول تلقائي)»**:

1. A dialog takes the page or post link, prefilled with the page he is on. He presses «ابدأ».
2. The app opens it and scrolls slowly: 55% of a screen every 1.5 s, and it stops by itself when the
   comments stop growing (four quiet steps) or at 60 steps.
3. It reads up to **four** permalinks from the posts on that page ([CollectJob.clampPosts] keeps it
   between one and five).
4. It opens the first post, reads its comments with the collector that already existed, then waits a
   **drawn 40-90 s** before the next one - «عدد بسيط في أوقات عشوائية». No fixed rhythm, and no
   scheduling at all: a run happens when he taps it, never on a clock.
5. A progress dialog says what it is doing (opening, scrolling with the visible comment count, waiting
   N seconds, opening post 2 of 4) and has one button: **وقف**.
6. At the end: one CSV, raw - post link, comment author (empty if the page did not show one), the time
   as written, and the comment text. No filtering of any kind: the price work is his, on his side.

## The rule that outranks the rest

A verification or a warning stops the run on the spot: the page checks every step for a captcha frame
or for the words Facebook uses for a checkpoint, the run reports `challenge`, and the app stops - no
retry, no second attempt, nothing else opened. Whatever was collected before that point is offered as
a CSV, and the dialog says what happened.

Read only, throughout: the run scrolls and navigates to posts. It never posts, likes, comments, joins
or messages, it never clicks anything, and it never touches a video or the feed rules.

## Safety rails

- **The feed is refused.** The scroll returns `feed` on the home page, so a run cannot start there.
- **One run at a time**; the dialog cannot be dismissed by tapping outside.
- **A 45 s ceiling per page**: a page that never finishes loading stops the run instead of hanging
  (the ceiling is off during the drawn pause - the pause is the plan).
- **A page that leaves Facebook stops the run.**
- Comments come from the collector that already existed; the only new reading is the post links, which
  are taken from each post's own timestamp link and never from a profile or a like.

## Checks

- Unit tests **118** (7 new: the post cap, the pause between posts being drawn between 40 and 90 s and
  clamped, what a page report means, CSV quoting, and the raw export's header and empty author).
- New harness `auto-scroll` **16/16**: it starts on a post and moves less than a screen per step; it
  refuses the feed and a page with no post; it stops when comments stop growing; the cap ends it; a
  verification stops it before another scroll, with no timer left; a captcha frame does the same; an
  ordinary post is not a challenge; and the post links are only posts, absolute, deduped and capped.
- Everything else unchanged: `auto-refresh` 12/12, `bar-zoom` 59/59, `center-row` 33/33, `collect`
  25/25, `composer` 10/10, `document-start` 14/14, `fit-oscillation` 22/22, `fit-valve` 16/16,
  `player-button` 7/7, `reel-height-tick` 18/18, `reel-size` 14/14, `scan` ALL PASSED,
  `video-path-caption` 24/24, `visibility` 14/14. `restore`: 28 passed, 0 failed, harness still does
  not reach its own exit.

## Not verified on a device

- The whole run, end to end: no real page has been scrolled and no real post read by this code. What
  is tested is every decision, not one live page.
- Whether the comment collector finds comments on the post pages the run opens (it has never run
  against a live post either).
- Whether the words in the challenge list are the ones his pages use. If a run stops with `challenge`
  on a page that has no checkpoint, the list is one regex to narrow.
- The scroll rate: 55% of a screen every 1.5 s is a guess at "slow enough"; the report says how many
  steps a run needed.
