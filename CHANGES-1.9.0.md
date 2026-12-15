# FaceTop 1.9.0 (vc64)

Follow-up to the 1.8.9 report from his phone.

## The black-screen check no longer judges a page that is still loading

`surf[check=2 black=2 fix=1 layer=1]` on a `back=cold` return was the check firing at 600 ms on a page
that had not painted yet - to a pixel test, "not painted yet" and "dead surface" look the same.

- The check is not armed at all when the return was cold (a fresh load), and it skips itself while the
  page is still loading (`loadingNow || loadN > finN`), counting the skip instead of recovering.
- The report now carries the state at the moment of the check: `skip=<n> st=judged|skip-load load= fin= docAge=`.

## The row pass runs on the feed only, and only for a row that is one line

On a reel page there is no feed-style row - the rail on the right is a vertical stack - and a
half-matched row from a comment list is worse than no row at all.

- `centerRows()` returns early unless the page is the home feed or holds a `[role="feed"]`.
- Before writing anything, the three cells must be on one line (tops within 8 px) in a consistent order;
  a vertical stack reports `w=notoneline` and nothing moves.

## Download: what was checked about AV1, and what is not in this build

The refusal for his reel is `codec=av01 skipped=8 audio=aac groups=1`. AV1 is not in this build's
muxer, and this build does not change that: our writer emits only `vp09` and `mp4a` sample entries, and
the platform `MediaMuxer` does not accept an AV1 track either.

The fix needs media3's `Mp4Muxer`, which does write AV1, and that is a change of the merge path with a
real test behind it - not something to slip into a build he is testing on his own phone. Google's Maven
is reachable from the build machine (checked), so the dependency can be added; the work is:
swap `MediaMuxer` for media3's muxer in `DownloadService.mux`, keep VP9 and H.264 on the same path, add
AV1 to the picker after AVC/HEVC/VP9, and prove the output with a real AV1+AAC pair before it ships.

## Tested

Ten harnesses, all pass: bar-zoom 46/46, center-row 33/33 (new: a vertical stack is refused), fit
oscillation 19/19, fit-valve 13/13, reel-height-tick 17/17, reel-size 13/13, restore 34/34, scan ALL
PASSED, video-path-caption 24/24, visibility 14/14.

## Not tested

No device. The cold-return guard and the one-line guard have never run against a real page.
