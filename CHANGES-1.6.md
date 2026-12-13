# FaceTop 1.6 (versionCode 36)

Same package `com.ahmed.fbclean5`, same signing key (debug certificate, SHA-256 `d944bbd9…53cfc6`),
same four permissions, so it installs over 1.5. The certificate is a debug identity: sideload only,
and whoever holds the keystore can sign an update that installs over the app. The keystore is not in
this package or the source.

1.5 is kept behind 1.6 as the fallback.

## What changed

1. **Coming back to the app does not refresh the feed.** His report: the feed restarts the moment he
   leaves the app to answer a message and comes back. There were two causes, and both are handled.
   - Ours: nothing reloaded the page on resume, but two paths did reload it, and both are now fixed.
     A rebuild of the page while he is in another app no longer loads the whole feed in the
     background; it waits until he is back, so there is one load instead of two. And the scripts are
     no longer re-sent for every in-page navigation.
   - Facebook's: the page is no longer told it left. The lifecycle events (`visibilitychange`,
     `freeze`, `resume`) are stopped before any page handler sees them, and the visibility getters
     keep reporting "visible", so Facebook's own feed revalidation on return does not fire. Our own
     code reads the real state through the getters it saved first, so our timer still pauses in the
     background. A setting, **on by default**, controls it: "Keep my place: don't refresh the feed
     when I come back". Turned off, the page gets its events back.
   - The report line now says which case it was: `back=normal|activity|renderer|cold`, plus
     `life[create=… rend=… bg=…]` (screen builds, page-process deaths, times it went to the
     background in this process) and `noreload=1/vis=N` (the switch, and how many events it stopped).
2. **Compress a download, per download.** At the end of every quality list there is now one more row:
   "☐ اضغط الملف بعد التنزيل (أصغر)". It is off for every new pick, and it applies to that download
   only. After the file is saved the app re-encodes the picture at about 55% of its bitrate (HEVC
   when the phone has an encoder, H.264 otherwise) and copies the sound untouched. The result
   notification says what happened, with the sizes:
   - `تم الحفظ في المعرض · اتضغط: 48.2 ← 26.1 ميجا (وفّرت 22.1)`
   - `… · الضغط ما استاهلش (الأصلي …، المضغوط …)، فالنسخة الأصلية اتسابت`
   - `… · الضغط ما نفعش (السبب)، والنسخة الأصلية سليمة`
   The original is never touched until the smaller copy has been read back: it must have a picture,
   keep the sound the original had, run the same length to within a second, decode its first frame,
   and be at most 85% of the size while saving at least 512 KB. Only then is the copy written to the
   gallery and the original removed. Anything else keeps the original and says why. Progress is
   shown on the download notification (`ضغط الفيديو… 40%`).
3. **System integration, for smoothness.**
   - The page's scripts are read from the package on first use instead of at start, so the first
     paint does not wait for them.
   - The page's own timers are paused while another app is in front (`WebView.onPause`), so nothing
     of ours keeps working in the background.
   - `clean.js` is installed once per document instead of being re-sent on every in-page navigation
     (Facebook does a lot of those).
   - The manifest handles more configuration changes itself (density, font size, locale, layout
     direction, keyboard, navigation, night mode), so changing one of them no longer rebuilds the
     screen and reloads the feed.
   - `largeHeap`, so a long feed is less likely to have the page's process killed under memory
     pressure, which is what caused the reload on return in the first place.
4. Report line starts "FaceTop report 1.6".

## Tests

67 unit tests per variant (55 in 1.5; 12 new for the compression decisions: bitrate, the 85% and
512 KB rules, missing picture, lost sound, different length, a first frame that does not decode,
the message texts). Seven JavaScript harnesses in `tools/`: bar-zoom 16/16, fit-valve 10/10,
reel-height-tick 17/17, reel-size 13/13, restore 21/21, scan 17/17, visibility 14/14 (new: the page
never sees the app go away, our own timer still knows, the setting off gives the events back).

## Not tested, only his phone can say

- The compression itself. The re-encode needs a real encoder, and this machine has none: what is
  tested is only the decision that surrounds it (what is worth keeping, what must be refused, what
  the notification says). Whether the encode runs, how long it takes, whether the result plays, and
  how the sizes come out on his phone are all his to confirm. Many Facebook videos are VP9, and
  re-encoding VP9 to HEVC or H.264 at 55% often does not beat the 85% rule, so "الضغط ما استاهلش"
  is an expected answer, not a failure.
- Whether the feed now stays put. The two reload paths that are ours are removed, and Facebook's
  events are stopped, but only his phone can show it. If it still refreshes, the report line now
  says which case it was (`back=`), which is the next thing to fix.
- That pausing the page in the background does not delay anything he cares about on return.
