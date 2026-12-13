# FB Clean 5 Side 5.23 (versionCode 25)

Installs over 5.22 in place: same debug key, higher versionCode, settings and login stay.

## The problem

In 5.22 a download could save a different video from the one being watched. Three weaknesses in the
pick, all of which ended in "the newest stream that was sniffed":

1. Only the 4 most recently sniffed streams were considered. On a reel feed Facebook preloads the
   reels after this one, so the newest streams are often a different video, and the watched one could
   be missing from the candidate set entirely.
2. When the duration match failed, the fallback was the newest sniffed stream's group - the preload.
3. The duration match itself is fragile: it needs `video.duration` at the moment of the tap (0 while
   buffering) and `mediaPresentationDuration` in the harvested manifest (0 when the response was not a
   DASH XML). Two short reels of the same length also collide, and the old code then took the last
   matching group, which could be the previous reel.

## The fix

The page already tells the app which stream is playing: while a video plays, its file keeps receiving
byte-range requests, while a preloaded reel asks for its first bytes once and then goes quiet.

- `Sniffer` now records, per stream, when a byte-range request last arrived (`bytestart`/`byteend`).
- The pick considers every sniffed stream (up to 10), not just the newest 4.
- New rules, in order:
  1. the stream that is streaming now (a segment in the last 5 s) **and** whose duration does not
     contradict the video on screen - strongest; an unknown duration does not rule it out;
  2. nothing streaming: exactly one candidate matches the duration - unambiguous, used when paused;
  3. a live stream whose duration contradicts the on-screen one is a preload that is buffering, so it
     is ignored and the duration match wins;
  4. otherwise nothing is certain: the app says so and offers the report instead of saving a guess.
- Reading the on-screen duration now prefers a playing video over a paused one (the paused one may be
  the preload).
- The report line's pick section now ends with `seg=<seconds>s by=dur+live|dur|live|none`, so one
  report shows exactly which rule fired and how long ago the winning stream was fetched.

## Tested

- Builds clean; APK versionCode 25 / versionName 5.23, same signing key as 5.19-5.22.
- 10 JVM unit tests on the selection rules (`PickTest`), all passing: duration+streaming beats the
  preload, a single duration match wins without streaming, two reels of the same length are split by
  which one is streaming, same length with nothing streaming refuses to guess, unknown duration uses
  the streaming stream, a live stream with an unknown duration beats a quiet duration match, a live
  stream that contradicts the on-screen duration loses to the duration match, nothing known refuses,
  a stale stream is not live, and a 0.4 s difference still counts as a match.

## Not tested (needs the phone)

- Nothing was run on an Android phone.
- The segment signal is the one assumption: it needs the reel to be playing (or at least buffering)
  when he taps download. If he taps while nothing is streaming and two reels share a duration, the app
  now refuses with a message instead of saving a wrong file; tapping again while the reel plays should
  pick it.
