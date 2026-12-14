# FaceTop 1.8.3 (vc57) — client hints, in the headers and in JavaScript

The user agent alone did not get past Facebook's refusal to log a WebView in (1.8.2). This build adds
the two things that sit next to it, filled from the same numbers so all three agree.

## 1. `Sec-CH-UA-*` request headers — `androidx.webkit`

`WebSettingsCompat.setUserAgentMetadata()` (androidx.webkit 1.18.0, `WebViewFeature.USER_AGENT_METADATA`),
called once per WebView in `buildWeb()`, with `Hints.metadata()`:

| hint | value |
|---|---|
| brands | `Chromium <major>`, `Google Chrome <major>`, `Not_A Brand 99` (Chrome's own grease brand) |
| full version / full version list | the WebView's real full version, e.g. `143.0.7499.146` |
| platform / platform version | `Linux` / `6.5.0` |
| architecture / bitness | `x86` / `64` |
| mobile | `false` |
| form factors | `Desktop` |

That is the same story as the user agent (`X11; Linux x86_64 … Chrome/<major>.0.0.0`), including the
part that matters most: Chrome reduces the *user agent* to `major.0.0.0` but keeps the real full
version in the hints, and now so do we.

## 2. `navigator.userAgentData` — document-start script

`Hints.js()` is installed with `WebViewCompat.addDocumentStartJavaScript()` (`WebViewFeature.DOCUMENT_START_SCRIPT`),
so it runs before the page's own scripts. It defines `userAgentData` on `Navigator.prototype` with the
same brands, platform, architecture, bitness, mobile flag and full version, and a
`getHighEntropyValues()` that answers with the same numbers.

It deliberately does nothing when the page already has a `userAgentData` naming Google Chrome: on a
WebView that supports the metadata API the object is already correct, and replacing a native object
with a plain one is a difference a page could notice. On an older WebView (`DOCUMENT_START_SCRIPT`
unsupported) the script is pushed from `onPageStarted` instead - later than ideal, but before the page
finishes.

## The dependency

This is the app's first runtime dependency: `androidx.webkit:webkit:1.18.0`, which brings
`androidx.annotation` and `androidx.core`. `android.useAndroidX` is now `true` in `gradle.properties`.
Cost: the APK grew from 2.23 MB (1.8.2) to 2.97 MB. Nothing else in the app changed.

## Which of the two is the one that matters

The headers are the one. Chrome sends `Sec-CH-UA`, `Sec-CH-UA-Mobile` and `Sec-CH-UA-Platform` on
every request, and Google's own note says a WebView sends client hints only when the app keeps the
default user agent - so before this build a client claiming Chrome sent no hints at all, which is a
contradiction in itself. The JavaScript shim is redundant on any WebView new enough to have the
metadata API (his is), because the same metadata feeds `navigator.userAgentData`; it is kept as the
answer for older engines and as a guarantee that the JS side cannot disagree, and it stands down by
itself when the native object is already right.

## Not tested

No device. Nobody has tried to sign in with this build.
