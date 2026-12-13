# FaceTop 1.5 (versionCode 35)

Second round after the 1.3 review, on his instruction to keep improving without waiting between
rounds. Same package `com.ahmed.fbclean5`, same signing key (debug certificate, SHA-256
`d944bbd9…53cfc6`), same four permissions, so it installs over 1.4. As before, the certificate is a
debug identity: sideload only, and whoever holds the keystore can sign an update that installs over
the app. The keystore is not in this package or the source.

## What changed

1. **Getting back finds the post again even when its link is gone.** 1.4 remembered only the post's
   link, and a restore failed whenever Facebook served the feed with different links. The app now saves
   the three topmost posts, each with its link and a text fingerprint (author and the start of the
   post, leaving out every word with a digit because times and counts change). On return it looks for
   the post by link, then by text, then for the posts just below it, and puts the reader back at the
   saved offset. The posts below are used only after 4 seconds, so the post itself gets its chance to
   load first. A post with no link at all can now be saved by its text. The report line says how it was
   found: `restore=ok` (link), `ok/fp` (text), `ok/nb1`, `ok/nb2` (a neighbour), or `miss`. A 1.4
   install's saved place still works.
2. **Scrolling stays light.** The late-ad re-check from 1.4 (up to four reads per post) now skips a
   post that is far off screen and runs when it comes back, using an IntersectionObserver, which needs
   no layout. A post that is hidden or has used its four looks is no longer observed. Without the API
   the 1.4 behaviour stays.
3. **Full storage is refused up front.** A download that could not fit used to fail at the very end
   with a vague message. It is now refused before the first byte, with the space it needs.
4. **A longer retry.** A dropped connection is retried up to six times, about 9 seconds in all (it was
   four attempts, 6 seconds, shorter than a switch from Wi-Fi to mobile data).
5. **The result stays as a notification.** A toast lasts a few seconds. When a download ends while he
   is in another app or the screen is off, "saved" or the reason it failed now stays in the
   notification shade.
6. Report line starts "FaceTop report 1.5".

## Tests

55 unit tests per variant (53 in 1.4, 2 new: five-attempt recovery, refusal for lack of space). Six
JavaScript harnesses in `tools/`: bar-zoom 16/16, fit-valve 10/10, reel-height-tick 17/17, reel-size
13/13, restore 21/21 (8 new: fingerprint saved without digits, link-less post saved, found by text
when the link changed, neighbour only after 4 s, look-alike author not matched), scan 17/17 (6 new).

## Not tested, only his phone can say

Real Facebook pages and the real WebView: whether the fingerprint matches the same post after a
reload, whether the feed brings a neighbour, whether the observer cuts the cost while scrolling, and
how the result notification looks. The free-space check uses the phone's reported free space.

## Left alone

Anything that needs the real page structure to do safely, and cosmetic changes. targetSdk stays 34.
