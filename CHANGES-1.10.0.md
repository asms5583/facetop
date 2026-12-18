# FaceTop 1.10.0 (vc74)

Two things he decided on 18 December, in one build.

## 1. No floating control strip anywhere except inside a video he opened

His report on 1.9.9, with a screenshot: «الازار الغبية العايمة». The strip - mute, pause, fullscreen -
was floating over a **still image** on a post page, with a pause button on a picture that cannot pause.
Then: «بتطلع في أي حتة مش بس على الصور», and the decision: «شيلها خالص من كل مكان في الفيد، مفيش أي شريط
تحكم عايم. تفضل بس جوه الفيديو لما يتفتح».

The cause was the gate, not the placement. `barRejection()` asked the **route** first - reel, reels,
video page - and everything else fell into one branch that accepted any video at least 60% wide and
25% tall **wherever it sat on the page**. On a page that is not a player (a post, a photo, a profile,
a group, search) that is not a test for "a video he opened": it is a test any large video passes - a
background video, a preloaded one, or a video in a suggested post further down. The strip then placed
itself against that video's box, which is why it landed over a photo.

- On a page that is not a player, the only video the strip may belong to is one he opened **over** it:
  a fixed layer taking at least 80% of the width and 45% of the height - the overlay player. A feed
  card in a fixed wrapper is full width but short, so the height test separates them.
- The reels player, a `/videos/`, `/watch/` or `/video.php` page keep the strip as they had it.
- The report says why: `barGate=page` (the page is not a player) and `barGate=overlay` (fixed, but
  not big enough to be the overlay player) are the two new reasons.

**Not tested on a device.** The strip's disappearance is checked against the harness only.

## 2. Comment writing is off

«إضافة التعليقات غير فعالة» و«بتاخد وقت رهيب», then: «التعليقات مش ضرورية. شيل إضافة التعليقات خالص
من النسخة الجاية ونطورها بعدين».

The only place a comment can be typed in this app is Facebook's own composer, so it is hidden wherever
it appears - the bar docked under the feed and the one under a post - and the thread itself stays
readable. No rule of ours hides a comment, and the collector still reads what is on screen.

It is found by what it is, not where it is: a contenteditable textbox whose own label, or its two
parents' labels, say "comment" / «تعليق». The search box, the post composer and Messenger's message box
say something else and are left alone. What gets hidden is the nearest short ancestor (140 px or less)
of that box, stopping at the article - so a post is never hidden with its composer.

To put comment writing back: delete the `hideComposer();` call in `scan()`.

### Was it a 1.9.9 regression?

No. The 1.9.8..1.9.9 diff is 12 lines and every one of them removes work: the stranger, suggested,
reels and word rules now require a feed ancestor, and `scan()` skips articles nested inside articles.
Neither touches a text box, a button, focus, or any event handler. The two likely causes of a slow
comment on the desktop page in a WebView are outside that diff: the composer re-laying out the whole
document at page zoom 75% on every keystroke, and Facebook's own desktop composer being heavy in a
WebView at 188% text zoom. Both are gone with the composer.

## Checks

- `bar-zoom` 53/53 (six new cases: a photo post page, a post permalink, a profile, the overlay player
  over a post, a fixed card wrapper, a video page), `composer` 10/10 (new), `center-row` 33/33,
  `collect` 25/25, `fit-oscillation` 19/19, `fit-valve` 13/13, `reel-height-tick` 18/18,
  `reel-size` 13/13, `restore` 28 passes (the harness does not exit on its own; see the note in
  LESSONS), `scan` ALL PASSED, `video-path-caption` 24/24, `visibility` 14/14.
- JVM tests and the release build: see the build log in the report.

## Not verified

- No device. The composer's real markup is assumed to be a contenteditable with a comment label -
  that is what his screenshot shows and what Facebook has served for years, but the hide itself has
  not been seen on the phone.
- Whether hiding the composer leaves an empty bar where it was docked: the rule hides the nearest
  short ancestor, which should take the bar with it.
