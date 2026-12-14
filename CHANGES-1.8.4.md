# FaceTop 1.8.4 (vc58) — the page layer stays on Facebook

## What he saw

On www.instagram.com: back or resume, then a black screen with the post he was reading gone. His two
reports carry the numbers that name the cause: `hidden=5` on the Instagram page, and
`restore=resume/fallback`.

## The code path

`MainActivity.onPageFinished` injected `clean.js` on **every** page, and the resume restore ran on
every page too. Both were written for Facebook's markup.

1. **Hiding.** `clean.js` `shouldHide()` fires on three rules that Instagram also satisfies:
   `hasStranger()` looks for a button whose text is exactly "Follow" / "متابعة" (Instagram's own
   follow buttons); `C.reels` hides any `[role="article"]` that contains `a[href*="/reel/"]`
   (Instagram links every reel that way); `SUGG` matches the literal phrase "Suggested for you",
   which Instagram uses. `hide()` sets `display:none !important`. Five elements were hidden on his
   Instagram page - the post among them. What is left where it was is the app's own dark surface
   (`#18191A`), which is the black screen.
2. **Restore.** `onResume` → `armResumeRestore()` → `fireResumeRestore()` →
   `window.__fbcRestoreResume` → `window.__fbcRestore`, which looks for the saved Facebook post. On
   Instagram it cannot find one, so it reports `miss`/`none`, and the resume path turns that into
   `fallback` and calls `resumeFallback()`, which does `window.scrollTo(0, y / h * now)` with a pixel
   position saved from a Facebook feed. Instagram scrolls inside a div, not `documentElement`, so
   that scroll walks the page past its content - more empty dark space.
3. **Back.** `Back.plan()` is a Facebook rule: find the feed ("/") behind, else load the feed. From an
   Instagram post with no "/" behind it, it returned "load the home page", i.e. facebook.com - the
   post thrown away.

Nothing is recreated on resume in his reports (`load=6 fin=6` in both), so the page was never
reloaded: the post did not disappear because of a reload, it was hidden, and the viewport was moved.

## The fix

- `Cfg.isFacebook(url)` - the four hosts the app is for, as one list (`Cfg.HOSTS`, which
  `allowedHosts` now is), and a test for a URL's host.
- `clean.js`, `harvest.js`, the `__fbcCfg` push and `__fbcScan` are injected only on those hosts.
- The resume restore is armed, fired and applied only on those hosts.
- `onBackPressed` on any other page steps back through history (and leaves the app when there is no
  history) instead of loading the Facebook feed. On Facebook pages the rule he asked for is unchanged.

## Not fixed, and worth knowing

The downloader refuses Instagram by design: `Fetcher.isCdn()` accepts only `fbcdn.net` hosts, so an
Instagram media URL (`scontent.cdninstagram.com`) fails with «رابط غير مسموح» before a byte is read.
That was true in 1.8.1 too, so it is not a regression - Instagram video download has simply never
worked. Supporting it is a separate piece of work: allow that host and read Instagram's own JSON for
the video URL.

## Not tested

No device. Nobody has navigated back on an Instagram page with this build.
