# FaceTop 1.9.5 (vc69)

## The comment collector

He wanted real prices out of Facebook comments on his phone, and the rule was absolute: nothing may write
to Facebook and nothing may risk his account.

- **Menu: «اجمع تعليقات البوست».** It reads the post he is looking at, and only what is already rendered.
  No login of its own, no posting, commenting, liking, joining or messaging, and no navigation.
- **Expanding is bounded and on his tap only.** It clicks Facebook's own «عرض المزيد من التعليقات» at most
  four times, 1.2 s apart, and stops early when a click brings nothing new.
- **What it shows**: the number of comments, how many times it expanded, and the prices it found - each
  one with its number, unit (كيلو / لتر / كيلو ونص), region when the comment names one, and the author.
  The original comment is always kept beside the number, in the dialog and in the export, so nothing is
  invented.
- **Export**: a CSV that opens in Excel without arguing - UTF-8 with a BOM, prices first, the comment
  beside them - shared through the share sheet from a private content URI.
- **If he is not on a post**, it says so plainly instead of failing silently.
- Report: `cc[n=<comments> clicks=<n> prices=<n>]`, and the same line goes into the app log.

The feed is untouched: the collector runs only when the menu entry is tapped, and its page code lives in
the same asset as everything else - no new WebView, no background work.

## Tested

- New harness `tools/collect-harness.js`: 15/15 on the price reader - a kilo price, a litre price with a
  decimal comma, «كيلو ونص», two prices in one comment, a number with no currency ignored, an absurd value
  dropped, a region from a named town and one from the sentence, and a Latin price.
- `assembleRelease test`: BUILD SUCCESSFUL, 104 JVM tests, 0 failures (menu now six doors).
- Harnesses: restore 34/34, bar-zoom 46/46, center-row 33/33, scan ALL PASSED, collect 15/15.

## Not tested

No device: the collector has never run against a real Facebook post, so how many comments it can pull
from his feed, and how the CSV opens on his phone, are both unknown. The comment detection depends on
Facebook's own `aria-label="Comment by …"` markup; if his feed renders comments without it, the collector
will report zero comments rather than invent any - and that report line is how we will know.
