# FaceTop 1.9.9 (vc73)

## Search: the rules that were eating it

«إخفاء الغرباء» hides any post that carries a Follow / Join / Add friend button. Inside the feed that is
what it is for. On a **search results page** every page and person carries exactly that button, so the rule
hid the results themselves - which is what "البحث مش شغال" looks like from his side.

- The stranger, suggested, reels and word rules now apply **only inside a feed** (`[role="feed"]`).
- The sponsored rule stays page-wide: an ad is an ad wherever it appears.
- On search, a profile, a group or a post page nothing of ours hides a post any more.

## Comments: not judged, not read

`scan()` walked every `[role="article"]` in the document, and a **comment is an article inside an
article**. Two consequences, both fixed:

- A comment whose text matched a rule could be hidden - a comment disappearing from a thread he opened.
- Opening a post with many comments made the scan read every comment's text on every mutation batch,
  which is the expensive part of the pass.

Comments are now skipped entirely: they are not posts, and nothing of ours needs to judge them.

## Browsing comfort

Together with 1.9.8 (no double-tap zoom, no font autosizing, lighter scan and row pass), this is the
browsing pass he asked for.

## Tested

- `scan` harness extended: a search result with a Follow button is **not** hidden, the same post inside
  the feed **is**. ALL PASSED.
- `assembleRelease test`: BUILD SUCCESSFUL, 104 JVM tests, 0 failures. All eleven harnesses pass.

## Not tested

No device: whether search actually returns results now is his to confirm. The rule change is narrow and
reversible, but only his search page can prove it.
