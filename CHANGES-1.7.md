# FaceTop 1.7 (versionCode 37)

Same package `com.ahmed.fbclean5`, same signing key (debug certificate, SHA-256 `d944bbd9…53cfc6`),
same four permissions, so it installs over 1.6. The certificate is a debug identity: sideload only,
and whoever holds the keystore can sign an update that installs over the app. The keystore is not in
this package or the source.

## What changed

1. **Compression is on by default, and it stays a per-download choice.** The last row of every quality
   list reads `☑ اضغط الملف بعد التنزيل (أصغر)`. It is ticked for every new pick, so a download is
   compressed unless he unticks it, and one tap turns it off for that download only. It is not a
   setting: the next picker opens ticked again. Everything else about the compression is unchanged
   from 1.6: the original is saved first, the copy only replaces it after it has been read back and
   found smaller with a picture, the sound the original had, and the same length, and the result
   notification says which of those happened, with the sizes.
2. **The three player buttons moved out of the middle.** The app's own row (sound, play/pause,
   fullscreen) used to sit centred across the bottom of the picture, which is exactly where Facebook's
   own player controls are, so the app kept looking like the official one. It is now a vertical strip
   with a light border down the left edge of the picture, centred on its height: same three buttons,
   same order top to bottom, nothing reversed. That edge is the one place Facebook's reels leave
   empty, so it reads as the app's own control strip at a glance, and it stays clear of the caption
   (bottom left), the like/comment/share rail (bottom right) and the back arrow (top left). In true
   fullscreen it sits at the left edge, mid screen, above Facebook's seek bar. A picture too short to
   hold the strip still gets it just under the picture, as before.
3. Report line starts "FaceTop report 1.7".

Nothing else changed: 1.7 is 1.6 plus those two.

## Tests

67 unit tests per variant (debug and release, 0 failures). Seven JavaScript harnesses in `tools/`:
bar-zoom 18/18 (the two new checks are the strip's new place: left edge, not across the middle),
fit-valve 10/10, reel-height-tick 17/17, reel-size 13/13, restore 21/21, scan 17/17, visibility 14/14.

## Not tested, only his phone can say

- The compression itself, exactly as in 1.6: the re-encode needs a real encoder, and this machine has
  none. Whether it runs, how long it takes, whether the result plays, and how the sizes come out are
  his to confirm. A VP9 source often does not beat the 15% rule, so `الضغط ما استاهلش` is expected.
- Since the tick is now on by default, the first thing to watch is a download he did not want
  compressed: if he forgets to untick it, he still ends up with a working video either way, because a
  copy that fails a check never replaces the original.
- Where the strip lands on his screen. The geometry is checked against a fake page (left edge, centred
  on the picture, kept on screen at any zoom, under the picture when it is too short), but only his
  phone shows whether Facebook's own overlays get in its way at that spot.
- What still makes the app look like the official one: the Facebook header at the top, the tab bar at
  the bottom and the feed's own look are Facebook's own markup, which this app loads and does not
  redraw. Changing those is a separate, bigger decision.

## Back press, added before delivery

He asked for it while 1.7 was waiting: back, anywhere in the app, goes to the main page and never
unwinds history one screen at a time; on the main page the first press asks and the second leaves.
It ships in this build, because it is one rule in one file with unit tests, not a change to the page.
`versionCode` is 38: the 1.7 APK that was handed over first was 37 and must never be reused.

## Profile video: the picture zooming in and out, fixed

Opening a video from a profile page put us on a /reel/ address, so the reel width fit ran there too.
The fit widens a narrow portrait reel; his video was landscape, so the zoom grew the player and its
fixed-width rail to 420 px on a 360 px screen, the refit could not converge, and the next tick did it
again - the picture zoomed in and out over and over. The fit now refuses a landscape video, and a
page-level breaker leaves any page alone that keeps refusing the fit (three applies or two refusals
on one path), until the path changes. `versionCode` is 39.

## The control strip, redesigned from his screenshot

The three buttons were 44 px in a capsule with a white outline, and when the picture was too short to
hold them they were placed under it, on top of the avatar and the caption. They are now 56 px with
drawn white icons at one weight (no emoji), in a solid dark capsule with a soft shadow, with a pressed
state that shows at once and a capsule that takes its own taps. Placement: the free black gutter left
of the picture first, then inside the picture at its left edge, never below the picture.
`versionCode` is 40.

## Open the file from the finished-download notification

He asked for it looking at the notification: «عاوز اعمل فتح او استعراض للفيديو اللى نزل». The download
already writes into the gallery through MediaStore and gets a content URI back, so the result
notification now carries that URI: tapping it opens the picture or plays the video in whatever app
handles it, straight from the shade, with a read grant for that one file. A video also gets a
«تشغيل» action. A picture gets no action, because there is nothing to play. The notification text is
unchanged; the collapsed line is still «تم الحفظ في المعرض». `versionCode` is 41.
