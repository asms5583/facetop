# FaceTop 1.8.1 (vc55) — upload, camera, microphone

Built from the 1.8 source (vc53). Three things were added, nothing else was rewritten.

## 1. Upload from the page

`MainActivity` overrides `onShowFileChooser` on the `WebChromeClient`. The page's own file input
opens the system picker (`FileChooserParams.createIntent()`, ACTION_GET_CONTENT) with whatever
types the input accepts, so photos, videos and general files all come from the same picker he knows
from the official app. Multiple selection works when the input allows it.

The callback is answered in every path: a picked file arrives through `onActivityResult` and
`FileChooserParams.parseResult`; a cancel, a picker that returns nothing, a second request arriving
while one is open, and a device with no picker at all each answer the page with `null`. That last
part is the point — an unanswered `ValueCallback` leaves the page's upload button dead until the
app is restarted.

## 2. Camera and microphone inside the page

`onPermissionRequest` is overridden. It grants only `RESOURCE_VIDEO_CAPTURE` and
`RESOURCE_AUDIO_CAPTURE`, only when the request's origin is one of the app's own hosts
(`facebook.com`, `fb.com`, `fbcdn.net`, `fbsbx.com` and their subdomains — the same list
`allowedHosts` already uses for navigation). Everything else, including screen capture, is denied
without a dialog.

When Android has not granted CAMERA or RECORD_AUDIO yet, the app asks with
`requestPermissions`, keeps the page's request in `pendingPerm`, and answers it in
`onRequestPermissionsResult` with whichever of the two he allowed. A grant is per resource, so a
page that asks for both and gets one still works. A request the page cancels is dropped.

## 3. Manifest

`CAMERA`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`; `<uses-feature>` for camera and microphone with
`required="false"`, so the app installs on a device without either.

## Signing — the one thing that changes on the phone

The key the installed FaceTop carries is not on the build machine and is not in the repository
(`app/build.gradle.kts` points at `~/.fbc5/keys/debug.keystore`; the CI workflow creates a
throwaway one because the real key is private). This build is therefore signed with a **new key**:

    SHA-256 8bbbaf92a5962aea54405310af9fa4faa06303db5ce94f9742a337d53067624e

It will not install over the FaceTop already on the phone. He has to uninstall that one once, then
install this, then sign in to Facebook again inside the app. The same key has to be used for every
build after this one, or the same thing happens again.

## Not tested

No device was available. The build compiles, the 89 existing JVM tests pass, and the APK was read
back with `aapt dump badging` and `apksigner verify`, which is what these checks can prove. What
they cannot prove, and what he will be the first to see:

- that Facebook's own upload button actually opens the picker on his account and the picked photo
  or video uploads (the composer, a story, a comment, a message attachment);
- that the page's camera and microphone work — recording a video, a voice note, a video call;
- that the Android permission dialogs appear once and are remembered afterwards;
- whether Facebook's file input carries `capture`, which would open the camera directly instead of
  the picker. Not handled: `createIntent()` ignores it.
