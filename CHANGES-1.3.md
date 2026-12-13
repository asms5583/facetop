# FaceTop 1.3 (versionCode 33)

A release-type build of the same app, with the pick list he asked for, the button row in true
fullscreen, and a real launcher icon. Same package `com.ahmed.fbclean5`, same signing key, same four
permissions (INTERNET, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS), so it
installs over 1.2 and keeps the Facebook session and settings.

## The app's identity is a debug certificate

This has been true since 1.0 and is worth stating plainly, because it does not change with this
build:

- The APK is signed with the standard Android debug identity (`C=US, O=Android, CN=Android Debug`,
  SHA-256 `d944bbd9…53cfc6`, self-signed). 1.3 is signed with the same key on purpose: a different key
  would make Android refuse to install it over 1.2, and the only way out would be an uninstall, which
  wipes the app's data including the Facebook session.
- Because it is a debug certificate, it can never be uploaded to Google Play. This is a sideload app.
- Anyone who holds that keystore can sign an update that installs over this app with no warning and
  keeps his session. The keystore lives in private storage on the build machine and is not inside any
  package or source zip.
- 1.3 is a release-type build of the same app, not a new identity: `android:debuggable` is gone, but
  the certificate, package and signature stay the same.

## What changed

- **Release build.** 1.3 is built as a release variant: not debuggable, minify off (same as 1.2), so
  nothing on the phone can attach a debugger to his Facebook session, and the platform optimisations
  that a debuggable build turns off are back on.
- **Launcher icon.** A proper adaptive icon: deep navy background, white download arrow, teal
  baseline bar. It has a foreground layer, a background colour and a monochrome layer for themed
  icons, and the art stays inside the 66 dp safe zone, so the circle and squircle masks do not clip
  it. Before this build the app pointed `android:icon` at a system drawable, so it had no icon of its
  own.
- **Pick list (the main ask).** When the picker cannot identify the video on screen, the app no
  longer stops at a refusal dialog with a dead button. It lists what was actually harvested, one row
  per stream: its length, its best video quality, and a marker on the row whose length matches what
  is on screen. He picks one and it downloads. The app still never guesses by itself; when the list
  is empty (nothing harvested at all) the refusal message stays, and the report records that a row
  was chosen by hand.
- **Button row in true fullscreen.** The row used to be hidden whenever `document.fullscreenElement`
  was set. It now appears there too: inside the fullscreen element (the only subtree a browser
  renders in fullscreen), centred on the screen and placed above Facebook's seek bar rather than
  hugging the picture edge.
- **Report.** The prefix is `FaceTop report 1.3`. `pick[...]` keeps `on=`, `cands=`, `durs=`, `seg=`,
  `new=` and `by=`, and adds `manual=<seq>` when he chose a row from the pick list. `page[...]` keeps
  `in=` and adds `fs=1` when the row is drawn in fullscreen (0 otherwise, `-` when unknown).

## What was checked here

- 41 unit tests pass in each build variant (82 runs across debug and release), including the picker
  rules, the report fields and the resume guard.
- The five JS harnesses pass against the shipped `clean.js`: bar-zoom 16/16, fit-valve 10/10,
  reel-height-tick 17/17, reel-size 13/13, restore 11/11.
- Artifact identity on the release APK: certificate `d944bbd9…53cfc6` (same as 1.2), no
  `android:debuggable` attribute and no `application-debuggable` flag, package `com.ahmed.fbclean5`,
  versionCode 33, versionName 1.3, targetSdk 34, minSdk 29, the same four permissions.
- The compiled icon resources were read back out of the APK: adaptive-icon with background,
  foreground and monochrome layers, background `#0F1A24`, and the three foreground paths with the
  approved coordinates.
- The dex inside the APK carries `FaceTop report 1.3` and the pick-list strings.

## What was not checked here

Anything on a phone. Specifically: whether the pick list appears where he expects and its rows read
well; whether the row in true fullscreen sits clear of Facebook's seek bar and caption on his screen;
and how the icon looks on his launcher.

## Known limits, deliberately left

- In true fullscreen the row is placed a fixed distance above the bottom of the screen. If Facebook
  moves its seek bar, the row can overlap it; `fs=1` in the report is how we would see that.
- The pick list can contain streams that belong to other videos (that is exactly the case it exists
  for), so a wrong row is possible. It is his choice, marked in the report, and never a silent guess.
- targetSdk stays 34, so Android 15's six-hour `dataSync` foreground-service limit does not apply.
  Raising it later needs `Service.onTimeout` handling first: stop cleanly, keep the partial file and
  its sidecar so resume still works.
- The redirect host check on downloads and the FBC bridge being reachable from every frame are
  unchanged, and stay on the list for a later build.
