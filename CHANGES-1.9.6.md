# FaceTop 1.9.6 (vc70)

## The comment collector finds his comments now

1.9.5 assumed every comment carries `aria-label="Comment by …"`. His build does not: his page shows
«Ramdan Mo · 3w» with Reply underneath and nothing matching that label, so the collector answered
«مفيش تعليقات» on a page full of them.

Four strategies now run in order, each counted, and the one that matched is named in the result:

1. **aria** - `aria-label` starting with "Comment by" / «تعليق من».
2. **article** - a `[role="article"]` block that carries a Reply control. His comments are exactly that.
3. **data** - Facebook's own markers: `[data-commentid]`, `[data-comment-id]`, `[data-testid*="comment"]`,
   `[data-ft*="comment"]`.
4. **shape** - nothing above matched: the smallest blocks that hold a name, a time, text and a Reply
   control under them.

The scope changed too: the collector used to need a `[role="article"]` post on screen and reported "no
post" without one. It now falls back to `[role="main"]`, then the page.

When nothing matches, the dialog and the log carry **what the page actually looks like** where a comment
should be - tag, attributes and child count of the six likeliest containers, never the text - so the next
build targets the real markup instead of guessing again.

Report: `cc[n=… clicks=… prices=… how=article [aria=0,article=3,data=0,shape=0]]`.

## Tested

- `tools/collect-harness.js` 21/21: the price reader (as before) plus the helpers the strategies depend
  on - Reply / «رد» recognised as a reply control and «أعجبني» not, «3w»/«3 أ»/«12 د» recognised as times
  and a price not, a person's name accepted and a control label rejected.
- `assembleRelease test`: BUILD SUCCESSFUL, 104 JVM tests, 0 failures.
- restore 34/34, bar-zoom 46/46, center-row 33/33, scan ALL PASSED.

## Not tested

No device: which strategy wins on his page is a prediction, not a fact. My expectation is **article**,
because his screenshot shows each comment as a block with its own Reply control and Facebook's own
`[role="article"]` wrapper is what those blocks usually are. If it comes back `how=none`, the dialog will
carry the container shapes and the next build will match them exactly.
