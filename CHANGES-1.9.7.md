# FaceTop 1.9.7 (vc71)

## The collector only works on a thread it can establish

1.9.6 fell back from the post to `[role="main"]` and then to the whole page. On a feed, or a page with
several posts, that would sweep comments from unrelated posts into one CSV without saying so - worse than
returning nothing.

- **One post article on the page** - that is the thread (`article1`).
- **Several posts and not a single-post URL** - it refuses with «انت على صفحة فيها N بوست. افتح البوست
  نفسه الأول», collects nothing, and says so in the log (`collect-refused why=multi`).
- **No post article, but a single-post URL** (`/posts/`, `/permalink/`, `/photo`, `/videos/`, `/reel/`,
  `/watch/`, `story.php`, `photo.php`, `video.php`, `?story_fbid=`) and a `[role="main"]` - the page is the
  thread (`page-single`).
- **Anything else** - `nopost`, with the same clear message.

Diagnostics stay minimal: when a confirmed thread yields no comments, the dialog shows only the tag,
attributes and child count of the six likeliest containers - never comment text, never a commenter's name.

## Tested

- `tools/collect-harness.js` **25/25**: the price reader, the detection helpers, and four new cases for the
  scope rule - one post is the thread, a feed of three refuses, several blocks on a single-post URL use the
  page, and no post at all refuses.
- `assembleRelease test`: BUILD SUCCESSFUL, 104 JVM tests, 0 failures.
- restore 34/34, bar-zoom 46/46, center-row 33/33, scan ALL PASSED.

## Not tested

No device: whether his post page presents exactly one top-level `[role="article"]` is the assumption this
build rests on. If it presents several, the collector will refuse on his own post page and say so - which
is the safe direction, and the refusal message tells him what to do.
