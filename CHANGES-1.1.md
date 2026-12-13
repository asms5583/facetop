# FaceTop 1.1 (versionCode 31) — step 2: a download that continues

Installs over FaceTop 1.0 in place (same package com.ahmed.fbclean5, same signing key), so the
Facebook session and the settings stay. FB Clean 4.48 stays installed untouched as the fallback.
No new permission, no new notification: the four permissions are the same four as 1.0.

## What changed

1. **A download that breaks now continues instead of starting over.** The engine moved out of the
   service into `Fetcher.kt`, and it keeps the bytes it already has. The next attempt asks the server
   for the rest with a `Range` header, so a dropped connection costs seconds, not the whole file.
   - A 200 answer (the server ignored the range) or a file whose size changed means starting over, so
     two halves of different files can never be spliced together.
   - A 5xx, a 429 or a 408 is retried up to four times with a short backoff (400 ms, 800, 1600, 3200).
     A 4xx is not retried: a signed fbcdn link that is finished will not come back, and repeating it
     only makes him wait.
   - A short read is treated as a dropped connection, not a finished file.
   - Partial files are named after the link, not the moment, and kept for a day, so a second tap on
     the same video continues what is on disk. The notification says «استكمال» while it is doing that.
   - One download at a time: a second tap while one is running is refused instead of writing the same
     partial file from two threads.
2. **The button row now lands where it was meant to on a zoomed page.** In 1.0 the row's top was
   written as a screen value into a style, and on a page with the zoom at 0.77 that put it 23% too
   high (his report: `barTop=659`, rendered at `507`), which is over the video, the one place the
   row's own comment says it must never be. Both the row and the moved Facebook player group now
   divide by the zoom at the moment of writing, the way the height rule already did.
3. **Report line.** The prefix is `FaceTop report 1.1:` and it carries three new things:
   - `hosts=N[a,b,c,d,e]` — how many distinct hosts the page reached for that are not Facebook's own,
     and the first five names. This is what settles the `blk=0` question: the block list can only ever
     match one of these.
   - `reqs=N` — every request the WebView made through `shouldInterceptRequest`.
   - `dl=r/t/KB` — downloads: how many continued from bytes on disk, how many attempts were repeated,
     and how many KB were not fetched twice.
   - and `cut=0|1` in the page block: 1 means the picture runs past the bottom of the screen, so
     "under the video" is off-screen.

## What was checked, and what was not

Checked here:
- 31 unit tests pass (13 in 1.0, 18 new). Ten of them are the resume rules; eight run the real engine
  against a real socket and a real file:
  - the whole file downloads and matches byte for byte;
  - a connection that dies after 120,000 bytes of 300,000 resumes with `Range: bytes=120000-` and the
    result is still the exact original;
  - a server that ignores the range and sends the whole file again does not duplicate a byte;
  - a 404 is asked once, not four times; a 503 twice then a success is retried and completes;
  - a partial that does not belong to the file is thrown away, not spliced;
  - a partial that is already complete is accepted without a second request;
  - a non-fbcdn host is refused before any connection is made.
- the new `tools/bar-zoom-harness.js` passes 7/7 against the shipped `clean.js`, and fails 4 of 7 against
  1.0's — reproducing 1.0's exact `507.4` for a written `659`. The four older harnesses still pass
  unchanged (fit-valve 10/10, reel-height-tick 17/17, reel-size 13/13, restore 11/11).
- the APK is versionCode 31, versionName 1.1, label FaceTop, signed with the same key as 1.0
  (d944bbd9…53cfc6), so it installs over the copy on his phone.

Not checked here: anything on a real phone. Specifically, a real interrupted download on his network,
and where the button row sits on a zoomed page in practice (the arithmetic is tested, the pixels are
not).

## Notes

- Nothing that touches the login, the cookies, the user agent or the page's own layout changed. The
  only change inside the page is where our own row is placed and one added report field.
- Cache: partial downloads live in the app's private cache and anything older than a day is removed
  when a download starts. Nothing new is written to the gallery.
- The report line now includes up to five host names (hosts only: no paths, no URLs).
