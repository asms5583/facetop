# FaceTop 1.0 (versionCode 30) — first step of the merge

Same app, new name: FaceTop. Installs over FB Clean 5 Side 5.27 in place (same package
com.ahmed.fbclean5, same signing key), so the Facebook session and the settings stay. FB Clean 4.48
stays installed untouched as the fallback.

This is step 1 of the merge. It is deliberately small: the name, and the first feature moved over
from FB Clean 4.48. Everything else in 5.27 is unchanged: downloads with sound and quality choice,
the reel fit, the position memory, the dark window, the safe intents, the report line.

## What changed

1. **Name.** The label is FaceTop (AndroidManifest.xml). Package and signing key unchanged.
2. **Network ad-block, moved from FB Clean 4.48.** Hosts that carry tracking, analytics or
   third-party ads are answered with an empty body before the page loads them
   (`app/src/main/java/com/ahmed/fbclean5/Block.kt`, used in `MainActivity.shouldInterceptRequest`).
   The list holds only hosts that carry no page content: the three Facebook tracking beacons, the
   Google ad and analytics hosts, and four ad exchanges. facebook.com, graph.facebook.com and
   fbcdn.net are deliberately not listed, so the feed and the video files are untouched.
3. **Report line.** The prefix is now `FaceTop report 1.0:` and it carries a new field, `blk=N`, the
   number of requests blocked since the app started. That is how we will see this working on his
   phone without asking him to test anything special.

## What was checked, and what was not

Checked here:
- the project builds and all unit tests pass, 13 of them, including 3 new ones for the host matching
  (blocks trackers and their subdomains; never blocks facebook.com, graph.facebook.com or fbcdn.net;
  matches whole labels, so `notdoubleclick.net` is not doubleclick);
- the APK is versionCode 30, versionName 1.0, label FaceTop, signed with the same key as 5.27
  (d944bbd9...), so it installs over the version on his phone;
- the four JS harnesses still pass unchanged (fit-valve 10/10, reel-height-tick 17/17, reel-size
  13/13, restore 11/11), which is expected because clean.js did not change.

Not checked here: anything on a real phone. Specifically, whether blocking those hosts changes how
fast the feed loads, and whether `blk=` shows a sensible number in his report.

## Notes

- No new permission, no new notification. The app still asks for internet only, and the download
  service keeps the notification it already had.
- The injection of the page scripts was not changed: clean.js and harvest.js already return early if
  they have been injected on the current page, so injecting them on both page events costs nothing.
