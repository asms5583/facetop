# FaceTop / Face Two

A small Android app that opens Facebook in a WebView and makes reading it calmer. The feed keeps its
place when you come back to it, Back returns to the feed in one press, ad and tracker hosts are
blocked before they load, the video controls are a strip beside the picture instead of on top of it,
downloads are written to the gallery (with an optional on-device recompression), and the
finished-download notification opens the file itself.

> **This branch (`face-two`) is Face Two** — a separate copy of FaceTop 1.14.0 that installs beside it,
> so the new shell can be tried without touching the app he uses every day. Package
> `com.ahmed.facetwo`, version **1.2.9** (`versionCode 34`), and its own signing key, which is **not**
> in this repository (see `SIGNING.md`). The build history is `CHANGES-FACE-TWO.md`. The tools, the
> page harnesses and the notes are shared with `main`, so a fix made here moves back to `main` unchanged.

- Kotlin, no third-party runtime libraries (JUnit is the only test dependency).
- `minSdk 29`, `targetSdk 34`, package `com.ahmed.facetwo` (the Kotlin namespace is still `com.ahmed.fbclean5`), current version **1.2.9** (`versionCode 34`).
- Personal, private build. Not on Google Play, and not meant to be.

## Build

Needs JDK 17, Android SDK with platform 34 and build-tools 34.0.0, and Gradle 8.7.

```sh
export ANDROID_HOME=/path/to/android-sdk     # or set sdk.dir in local.properties
gradle assembleDebug                         # or assembleRelease
gradle testDebugUnitTest testReleaseUnitTest # 76 unit tests per variant
node tools/restore-harness.js                # page harnesses: bar-zoom, fit-valve,
                                             # fit-oscillation, reel-height-tick, reel-size,
                                             # restore, scan, visibility
```

`.github/workflows/build.yml` is a working CI recipe for the same build.

## Signing: the one rule that matters

The signing key is **not** in this archive, and neither is its password. `app/build.gradle.kts` reads
the key from `FB5_KEYSTORE` (or `~/.fbc5/keys/debug.keystore` by default) and the password from
`FB5_KEYSTORE_PASS`. The certificate every build since 1.8.1 must carry has SHA-256
`8bbbaf92a5962aea54405310af9fa4faa06303db5ce94f9742a337d53067624e`; `SIGNING.md` has the rest.

**Do not build a version for this phone with a different key.** An APK signed with another key will
not install over the copy already on the phone, and the phone's copy will not install over it either:
switching keys means uninstalling first, which loses the login and the settings.

**متبنيش نسخة بمفتاح توقيع مختلف:** الـ APK اللي بمفتاح تاني مش هيتثبّت فوق النسخة اللي على
الموبايل، والرجوع ليها بعد كده محتاج مسح التطبيق وضياع الدخول والإعدادات.

## Where the reasoning lives

- `CHANGES-1.7.md` (and the earlier `CHANGES-*.md`): what changed in each version, and why.
- `PROBLEMS.md`: open and closed problems, each with the measurement that showed it. **Read this
  before changing anything**: several things that look like bugs are deliberate, and some fixes were
  tried and reverted.
- `LESSONS.md`: the traps already hit here (WebView lifecycle, zoom units, packaging a build).
- `PLAN-1.8.md`: what is planned next, including three known gaps that are not fixed yet.
- `app/src/main/assets/clean.js`: the page layer, injected into Facebook's page. The Kotlin side
  talks to it through the `FBC.*` bridge and reads back one diagnostic line in the report.
- `tools/*-harness.js`: page-level tests, run with node, no device needed.

## What cannot be checked off the phone

Recompression (MediaCodec), the WebView renderer lifecycle, whether a downloaded video actually opens
in the phone's player, and how a notification looks in the shade. Those need the phone; state them as
unverified instead of assuming a fix worked.
