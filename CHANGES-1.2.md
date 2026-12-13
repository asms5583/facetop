# FaceTop 1.2 (versionCode 32) — the download button does something, and the row moves inside the video

Installs over FaceTop 1.1 in place (same package com.ahmed.fbclean5, same signing key), so the
Facebook session and the settings stay. FB Clean 4.48 stays installed untouched as the fallback.
No new permission, no new notification: the same four permissions as 1.0 and 1.1.

## Why 1.2 exists

His 1.1 report says the download button does nothing, in the feed and inside an opened video, and
that the buttons are useful but should sit inside the video he opens rather than under it.

The report also says why the button did nothing:

    pick[on=13.2 cands=10 durs=24.5,18.3,16.4,23.8,19.4,167.8,167.8,13.2,13.2,13.2 seg=-1s by=none]

Three of the ten streams carry the same 13.2 s as the video on screen, so the "only a unique length
wins" rule could not decide; no stream had asked for a segment in the last five seconds, so the
"whatever is streaming right now" rule could not either; and there was no single file carrying sound
(`progressive=0`) to fall back to. The picker therefore refused, showed its «مقدرتش أربط الفيديو
بملفاته» dialog and never started the service. That dialog's positive button is «تقرير», which is how
the same report came to contain the pick line.

## What changed

1. **The picker sees every stream and can break a length tie by recency.** The candidate list is no
   longer the ten newest streams (on a reel feed those are the reels Facebook preloaded ahead) but
   everything still in memory, up to forty. When several streams share the on-screen length, the one
   that asked for bytes most recently wins, but only by a clear margin of 2 s or more: a buffered reel
   goes quiet within a couple of seconds, while a preload asks for its first bytes once and stops. A
   tie that is genuinely a tie still refuses rather than guessing.
2. **The report line says which rule could have fired.** `seg=` keeps its meaning (age of the newest
   segment inside the five-second window, -1 when nothing was live) and a new `new=` gives the age of
   the newest segment of any candidate. A next report can then say "the newest segment was 6 s old"
   instead of only "nothing was live".
3. **A download that never started can no longer look like one that finished.** `dl=` is now
   `started/done/failed/resumes/retries/KB` (per file, so a video with separate audio counts two).
   In 1.1 it read `0/0/0KB` both when nothing started and when everything succeeded.
4. **A second tap no longer disturbs a running download.** 1.1 refused the second start after posting
   a fresh foreground notification and then removing it, so the running download's progress vanished,
   and it called `stopSelf` with the newest start id, which is the running download's service. The
   refusal now happens in the screen before the intent is sent, and in the service it re-posts the
   running download's own last notification (Android requires a `startForeground` call after every
   `startForegroundService` or it kills the app) without removing anything and without `stopSelf`.
5. **The button row sits inside the opened video.** It is placed 10 px above the picture's bottom edge
   and centred on the picture rather than on the page, so on a zoomed page where the player sits
   off-centre the row lines up with the video. A picture too short to hold the row (under 142 px) keeps
   the old placement under it, so the row can never cover a small video. The report says which one
   happened: `in=1` inside, `in=0` under.

## The tap-through risk, named

The row used to sit under the video because of a finding from 5.x: taps over the video compete with
Facebook's own player handlers, and the app stuttered. That risk is back by request, so it is written
down here rather than discovered later:

- the container still ignores pointers (`pointer-events: none`); only the three round buttons take a
  tap, and each one stops the event and prevents the default;
- the row covers the lower ~192x52 px of the picture, which is where Facebook puts its own progress
  bar and part of the caption. A tap on the row reaches our button, not Facebook's player;
- if the video plays badly with the row over it, that is the thing to look for first, and moving the
  row back under the picture is one number in `clean.js`.

## What was checked, and what was not

Checked here:
- 41 unit tests pass (31 in 1.1, 10 new). Six of the new ones replay his exact ten durations: three
  streams at 13.2 s and no live segment still returns `by=none`; the same ten where one 13.2 s stream
  is 6 s old and the other two are 40 s and 95 s old now returns it as `dur+recent`; a 1.5 s gap stays
  undecided while a 2 s gap decides. The other four cover the resume guard: a file that changed size
  between attempts is not spliced, a slice from another offset is not appended, a slice without
  Content-Range is not appended, and the start offset comes from Content-Range.
- `tools/bar-zoom-harness.js` now runs 16 checks against the shipped `clean.js`, including: inside the
  picture and fully on screen when unzoomed; inside and correctly converted to page space when zoomed;
  under the picture when the picture is too short; centred on an off-centre picture; and kept on screen
  when the picture touches the right edge. It still reproduces 1.1's placement, so the earlier zoom fix
  is covered by the same harness.
- the four older harnesses still pass unchanged (fit-valve 10/10, reel-height-tick 17/17, reel-size
  13/13, restore 11/11).
- the APK is versionCode 32, versionName 1.2, label FaceTop, signed with the same key as 1.0 and 1.1
  (d944bbd9…53cfc6), with the same four permissions.
- the `clean.js` inside the built APK parses and passes the harness; the built dex carries the 1.2
  report prefix and the new picker rule.

Not checked here: anything on a real phone. Specifically, whether his next tap now finds the right
stream (the report will say, with `by=`), whether a download really completes on his network, and
whether the row over the picture interferes with Facebook's player.

## Known limit, deliberately not changed

In true fullscreen (after tapping Facebook's own fullscreen button) the row is still hidden: the code
skips the row whenever `document.fullscreenElement` is set, and that exclusion predates this build.
Enabling it there means the row lands over the seek bar and the caption on a screen where every pixel
is video, and it cannot be checked from here. It is a one-line change for 1.3 if he wants it, with its
own report.

## Review of Claude's 1.1.1 source (folded in only what was reproduced or read in our code)

- **Resume guard (the one that mattered):** confirmed. In 1.1 and 1.2 the size was written to the
  sidecar only after a pass finished, and a finished pass deletes the sidecar, so after a real drop
  the stored size was always -1 and the "file changed" check could not fire. Three new FetcherTest
  cases and one ResumeTest case were added; two of them fail on the 1.2 engine before the change (a
  different-size file after a drop was spliced; a 206 starting at the wrong offset was appended) and
  pass after it. Now: size written as soon as
  the server states it, a 206 is appended only if Content-Range starts at the last byte on disk and
  names the full size, and requests ask for `Accept-Encoding: identity`.
- **stopSelf with the newest start id, explicit foreground type on the refused start:** folded.
- **Gallery save failure:** the halves are now removed after a successful save, and a failed save
  deletes its half-written pending MediaStore row. The retained halves are only re-used if the
  sidecar survives, which it does not after a finished fetch, so the practical gain is the row cleanup.
- **mux() cleanup, 8 MB sample buffer, expired-link message (403/404/410), label «فيديو بدون صوت»,
  harvest.js rejection handler, README key note:** folded.
- Not folded: the GitHub workflow change (cannot be run here).
