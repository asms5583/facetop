# FaceTop 1.8.2 (vc56) — a user agent Facebook cannot read as a WebView

One change: `Cfg.kt`, plus one line in `MainActivity.onCreate`. Same signing key as 1.8.1, so it
installs over it with no uninstall.

## What he reported

After 1.8.1 he cannot sign in to Facebook inside the app. The credentials are correct (checked in
Chrome on the same phone), so this is Facebook refusing the login because the client says it is an
embedded browser.

## What was wrong with the old string

    Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36

- It had no `; wv` and no `Version/4.0`, so it did not carry either of the two tokens a WebView
  normally uses to name itself. That part was already right.
- The number `124` was typed in by hand. The WebView on his phone is newer than that, and a client
  claiming Chrome 124 while behaving like a much later engine is a mismatch Facebook can see.
- `Linux; Android 10; K` without `Mobile` is a combination no real Chrome sends: Chrome on Android
  always says `Mobile`, and Chrome's desktop string never says Android. So the string was a shape
  no browser produces - which is a tell of its own.

## The new string

    Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/<WebView major>.0.0.0 Safari/537.36

- **Shape:** what Chrome itself sends on Android with "Request desktop site" on. Desktop on purpose:
  a `Mobile` token would send Facebook to `m.facebook.com`, where none of `clean.js` (the row under a
  post, the reels, the ad units, the zoom) was ever written.
- **Version drift:** `<WebView major>` is read at start-up from `WebSettings.getDefaultUserAgent()`,
  the string the installed WebView reports about itself, so it follows every WebView update and can
  never fall behind. `Cfg.chromeMajor()` pulls the number out; `Cfg.desktopUa()` builds the string.
  The old `124` survives only as `Cfg.FALLBACK_MAJOR`, used if the WebView string has no `Chrome/`
  at all.
- **Where it is applied:** `Cfg.UA` is read by `MainActivity.buildWeb()` (`settings.userAgentString`)
  and by `Fetcher` for download requests. Both now get the same, current string; no call site
  changed. `Cfg.init()` is called once in `onCreate`, before the first WebView is built, so nothing
  is ever loaded with the fallback on a healthy device.
- **Client hints:** Google's WebView notes say a WebView sends User-Agent Client Hints only when the
  app keeps the default user agent. Because this app overrides it, the `"Android WebView"` brand is
  not sent either.

## Tests

`CfgTest` (5 cases): the version is read from a full WebView string and from Android 17's reduced
one; a string with no `Chrome/` gives none; the built string has no `wv`, no `Version/`, no `Mobile`
and ends `Chrome/<major>.0.0.0 Safari/537.36`; the fallback is a whole Chrome string. 94 tests pass
in total.

## Risk, honestly

- **This may not be enough.** The user agent is one of the tells, not all of them. With a custom
  user agent the WebView also sends no client hints, and a client that claims Chrome while sending
  none is itself inconsistent. Facebook's own announcement of the WebView block does not say how it
  detects a WebView, and at least one vendor documents that a fake user agent does not get around
  Facebook's block. If login still fails, the next lever is a `navigator.userAgentData` shim injected
  before the page's own scripts, then `androidx.webkit`'s `setUserAgentMetadata` (which means the
  app's first runtime dependency).
- **Page risk:** Facebook now sees a desktop Chrome client instead of an Android one, so the desktop
  markup it serves may differ in small ways. The rules in `clean.js` work on structure, and the page
  is still the desktop one, so the expected change is small - but it is the part of this build most
  likely to show up as something moved.
- **Downloads:** `Fetcher` sends the same new string to fbcdn. Video URLs there are not UA-bound as
  far as we have seen; worth one download to confirm.

## Not tested

No device. Nobody has signed in, uploaded, or recorded anything with this build.
