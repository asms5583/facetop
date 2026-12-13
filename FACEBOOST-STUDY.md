# Faceboost vs FaceTop: what is worth taking

Read on 12 December 2026 from the repository at tag `v1.2.25` (the source archive of
`https://github.com/Ufoex/Faceboost`, tag dated 9 December 2026). Every claim below comes from that
tree, and the file names are its own.

**Licence first.** Faceboost is **GPL-3.0**. It is a fork of `eepiemi/Materialbook` (GPL-3.0), which
is itself a fork of `ycngmn/Nobook` (GPL-3.0, archived). FaceTop has no licence file and is a private
personal build, but the source has now been handed to a third party, so treat it as distributed code:
GPL-3.0 lines copied into it would put the whole app under GPL-3.0, with its source obligations.
**Everything here is an idea, a shape, a rule or a test to write ourselves - no line of their code is
copied.** Where their approach is good, the note says what it achieves and how we would reach the same
place in our own structure.

## The two apps are not the same shape

| | Faceboost 1.2.25 | FaceTop 1.7 |
|---|---|---|
| Kotlin files in `app/src/main` | 114 | 14 |
| Runtime libraries | ~25: Compose + Material3, ktor, media3/ExoPlayer, WorkManager, DataStore, biometric, browser, webkit | none (JUnit only, tests) |
| Permissions | 20+: camera, record audio, storage read/write, boot completed, install packages, ignore battery optimizations, wake lock, three foreground services | 4: INTERNET, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS |
| minSdk / targetSdk | 26 / 36 | 29 / 34 |
| Page layer | 54 bundled scripts in `res/raw`, injected per origin | one `clean.js`, one `harvest.js` |
| Settings | DataStore, ~35 keys, plus JSON export/import | SharedPreferences, a dozen keys |

Their app is a full client with its own Compose UI around a WebView; ours is a thin, dependency-free
shell whose behaviour lives in one page script. That difference decides most of the comparison below:
where they solved a problem with a library, we usually have to solve it with a rule.

## Point by point, as asked

### 1. Self-update: `utils/UpdateChecker.kt`

What it does: `GET https://api.github.com/repos/Ufoex/Faceboost/releases/latest`, compare `tag_name`
against `BuildConfig.VERSION_NAME` with a dot-wise numeric compare, show a dialog with the release
notes, then download `assets[0].browser_download_url` into `cacheDir/updates/update.apk` and hand it
to the system installer through a `FileProvider`, falling back to opening the release page if the
download fails. `REQUEST_INSTALL_PACKAGES` is declared, and if the user has not allowed installing
from this app it sends them to the settings screen instead of failing.

What is careful about it: the install always goes through Android's own installer, so the user sees
the system prompt; a failed download degrades to a web page rather than a dead button; the notes are
parsed from a small markdown subset with per-language blocks.

What is not there: no signature check on the downloaded APK, no size or hash check, no pinning to a
release asset by name, and the "first asset" is trusted blindly. The real protection is Android's
own rule that an update must be signed by the same key, which turns a wrong-key APK into a failed
install rather than a hijack. A compromised repository could still ship a same-key APK.

**Ours:** nothing. Versions arrive by hand from the assistant, which is why every build must bump
`versionCode` and keep the key.

**Verdict:** the useful half is "know a newer version exists and tell him what changed", not
"download and install from a remote repo we do not control". An in-app installer would also cost a
fifth permission, and the four-permission rule is his. A version check that only opens the download
page in the browser keeps the benefit and none of the risk.

### 2. Permission organisation: `AndroidManifest.xml`, `utils/MediaPermissions.kt`

Their manifest declares everything the app could ever need up front (20+ permissions, including
camera and microphone), and the runtime side is narrow: `webMediaGrant` grants camera/microphone only
to `https` pages on Facebook's or Messenger's own domains, only for `RESOURCE_VIDEO_CAPTURE` and
`RESOURCE_AUDIO_CAPTURE`, and denies anything else a page asks for (protected media IDs, MIDI). That
split - a broad manifest, a narrow runtime gate - is deliberate: the manifest is what the store and
the user see, the gate is what the page gets.

**Ours:** four permissions, no camera, no microphone, no storage permission at all (downloads go
through MediaStore), no `REQUEST_INSTALL_PACKAGES`. Nothing in the app asks a page for a device
resource: `onPermissionRequest` is not implemented, so every page request is denied by default.

**Verdict:** ours is cleaner by a wide margin, and their gate is only necessary because they chose
to support Messenger calls. Worth remembering as the pattern **if** we ever add a device capability:
one runtime gate that checks origin and resource, denying everything not on an explicit list. Nothing
to port now.

### 3. The blocklist: `utils/BraveBlockList.kt`

A curated subset of Brave's adblock lists, parsed at runtime. Network rules (`||host^`, `|https://…`,
`*.host`, path prefixes) and `@@` exceptions only; cosmetic (`##`), CSS (`#$#`), scriptlet (`#%#`) and
inline-regex rules are skipped on purpose. Two rules keep it from breaking the app: the main frame of
a Facebook host is never blocked, and a whole-domain rule that would hit a first-party Facebook host
is ignored. Bootstrap from a bundled `res/raw/brave_blocklist.txt`, then refresh from
`raw.githubusercontent.com` with a fallback to the bundled copy on any failure. It runs in
`shouldInterceptRequest` and combines with their `adblock.js`, which hides sponsored DOM nodes: the
list rejects requests, the script hides what still renders.

**Ours:** `Block.kt` holds a hand-written host list with unit tests, applied in
`shouldInterceptRequest`, plus `clean.js` hiding sponsored nodes in the DOM. No remote update channel,
no text format, no exceptions mechanism.

**Verdict:** the interesting part is not the list, it is the **shape**: a plain-text list with an
explicit exception rule, a hard rule that first-party Facebook is never blocked, and a bundled copy
as the floor. The cost is a parser, a test suite for it, and a new trust channel (a raw GitHub file
that changes the app's behaviour without a build). A remote list is the one thing here I would not
add without his explicit yes, because it is a channel into his app that we do not sign.

### 4. Script injection: `utils/bundledScripts.kt`, `ui/screens/DocumentStartScripts.kt`

Two separate good decisions.

**Scripts only ever come from the signed APK.** Their comment says it plainly: the scripts used to be
fetched from `main` on GitHub at every launch, "which let anyone who could push to main run code
inside every user's logged-in Facebook page". That is the same reason our `clean.js` lives in
`assets/`. It is worth writing down as a rule so a future "let's update the script without a build"
idea dies on the spot.

**Per-script isolation.** The enabled scripts are concatenated, each wrapped in its own
`try { … } catch (e) { console.error(…) }`. Before that, one script throwing on a page Facebook laid
out differently stopped every script after it - they name the case: `adblock.js` failing on a photo
opened directly took the download and copy buttons with it. Ours is one large `clean.js`: the tick
functions each have their own `try`, but a throw at the top level of the file stops everything after
it, including the bridge registration.

**Document-start injection.** `WebViewCompat.addDocumentStartJavaScript(webView, script, origins)`
installs a script before Facebook's own scripts run, scoped to `https://*.facebook.com` and
`https://facebook.com`, with a `WebViewFeature.isFeatureSupported(DOCUMENT_START_SCRIPT)` check and a
graceful fallback when the WebView is older than Chrome 87. They use it for the things that have to
win a race: the PiP visibility wrapper (which has to wrap `IntersectionObserver` before Facebook
creates one), the page zoom, the feed prefetch, the "start on feeds" menu.

**Ours:** `clean.js` is evaluated in `onPageFinished`, i.e. after Facebook's scripts have already run,
which is exactly why we need an 800 ms tick and a re-assertion pass, and why the visibility spoof can
lose the race on a slow page. This is the single biggest structural idea in their tree for us.

**Verdict:** per-script isolation and the no-remote-scripts rule are cheap and clearly right. Moving
our page layer to a document-start script is a real gain but a structural change: it needs
`androidx.webkit` (our first runtime dependency), it changes the timing of every rule we have, and it
must be behind a config flag with the whole harness suite re-run. It does **not** fix the control
strip: that is our own write path, and the four causes are in `PROBLEMS.md` 2026-12-12.

### 5. Page restore: `utils/RendererRecovery.kt`, `utils/PageErrors.kt`, `utils/NetworkReturn.kt`

Their renderer recovery is a tiny, pure, testable pair:

- `rendererRecoveryUrl(pageUrl, home, lastLossAtMillis, nowMillis)`: the page that was showing if it
  is a Facebook page, **but if the renderer was lost within the last 60 seconds the page itself may be
  what killed it, so home is opened instead**. That second clause is the idea we do not have.
- `deadWebViewUrl(view)` reads `view.url` inside `runCatching`, because a WebView whose renderer is
  gone can throw on that read.
- A shared `RendererGoneClient` reports the loss on the main thread and returns `true`; the screen
  replaces the WebView (several WebViews can share one renderer, and each gets its own call).

`PageErrors.kt` is the other half of the same story: only four error codes count as "Facebook cannot
be reached" (`HOST_LOOKUP`, `CONNECT`, `IO`, `TIMEOUT`), because Facebook's own redirect after start
sometimes fails as `ERR_FAILED` and their error dialog then took the page away with the WebView.

`NetworkReturn.kt` is edge-triggered: it remembers "offline" and fires once when a **validated**
network comes back, so a page that failed for another reason (a name that does not resolve, a refused
connection) is not retried forever in a loop.

**Ours:** `onRenderProcessGone` rebuilds the WebView and reloads the same URL, always, with no
"twice in a minute" guard; it reads `view.url` unguarded; if he is in another app the reload waits for
`onResume`, which they do not do. Our `showError()` fires on **any** main-frame error except -3
(aborted), so an `ERR_FAILED` during Facebook's start redirect can put our error panel over a page
that was about to load. We have no network-return retry at all.

**Verdict:** the 60-second guard and the narrowed error codes are small, pure, unit-testable, and
directly reduce the "blank page / error panel" class of complaints. The clearest gains in the whole
study.

## Worth taking (ideas, in the order I would do them)

Each line: what it buys him, what it costs, what could go wrong.

1. **Renderer-loss guard: do not reload the same page if the renderer died twice within a minute;
   go home instead.** Buys: a page that keeps killing its own renderer stops producing a loop of
   reloads he has to watch. Cost: one pure function plus unit tests, a few lines in `rebuildWeb`.
   Risk: low - worst case he lands on the feed instead of the page he was on, once. Test: pure
   function cases (first loss keeps the page, second within 60 s goes home, a non-Facebook URL always
   goes home), and the report line already carries `back=renderer`.
2. **Narrow the error panel to real connection errors** (`HOST_LOOKUP`, `CONNECT`, `IO`, `TIMEOUT`),
   and add an edge-triggered "connection came back" retry that fires once per outage. Buys: no error
   panel over a page that is about to load, and a page that recovers by itself when the network
   returns. Cost: one predicate, one small state class, unit tests. Risk: low; the failure mode is
   the opposite of today (we show nothing where we used to show a panel), so the panel needs to stay
   reachable from the menu.
3. **WebView hardening flags set explicitly:** `allowFileAccess = false`,
   `allowContentAccess` left at the default, `safeBrowsingEnabled = true`, geolocation off, and the
   two `file://` access flags off. Buys: a library or an OS default change cannot quietly widen what
   the page can reach. Cost: four lines in `buildWeb`. Risk: very low, but file access off must be
   checked against our download picker path (we use content:// URIs, so it should be unaffected).
4. **Per-section isolation in `clean.js`:** wrap each independent block in `try/catch` so one throw
   cannot take the bridge, the download sniffer or the strip with it. Buys: robustness against
   Facebook changing one part of the page. Cost: mechanical edit plus a harness case that makes one
   section throw and asserts the others still ran. Risk: low.
5. **Settings export/import as a small JSON file** (their `SettingsBackup.kt` shape: a format tag, a
   version, a whitelist of keys with types, wrong-typed values skipped, developer options excluded).
   Buys: his settings survive an uninstall, which today wipes them, and a rebuild from Claude can
   carry them. Cost: one file picker each way (no new permission), a whitelist, unit tests for the
   type checking. Risk: low, but a bad import must never crash the app at launch - hence the type
   check.
6. **An update *check* that only opens the download page** - no installer, no new permission. Buys:
   he learns a new version exists without asking. Cost: one HTTPS GET to a URL we control plus a
   string compare, and a decision about which URL that is (the Files page, not someone else's repo).
   Risk: low. Note the contrast: their version downloads and installs an APK from a repository we do
   not own, which we are not doing.

## Not taking, and why

- **Their updater's download-and-install half.** Needs `REQUEST_INSTALL_PACKAGES` (a fifth
  permission), trusts `assets[0]` of a remote release with no hash or signature check, and points at
  a repository that is not ours. Android's same-key rule is the only thing standing between a bad
  asset and his phone.
- **The Brave list parser and its remote refresh.** A new unsigned channel that changes what the app
  blocks without a build, plus a parser and its tests. Our `Block.kt` plus `clean.js` already cover
  what he sees; the gain is speculative and the trust cost is not.
- **Camera, microphone, Messenger calls, PiP, app lock, biometric, Facebook notification counts,
  Compose UI, media3, ktor, WorkManager.** Whole features we do not have and he has not asked for;
  each drags in libraries or permissions that break the four-permission, no-dependency shape.
- **Rewriting the shell in Compose.** Their app is 114 files and 25 libraries; ours is 14 files and
  none. Nothing in his complaints needs that trade.
- **Fetching page scripts at runtime** (they removed it for a reason). Recorded in `LESSONS.md`.

## If the study's items are approved later

Order: 1, 2, 3, 4, 5, 6. Items 1-4 are page-layer and Kotlin-local, each with unit tests and no new
permission; item 5 adds a file picker but no permission; item 6 needs a URL decision from him. The
document-start injection idea (the biggest one) is deliberately not in that list: it is a structural
change to how the page layer loads, it needs a new dependency, and it should be its own build with
the whole harness suite re-run, after the strip fix has landed and been tested on his phone.

## Where we are cleaner today

- Permissions: 4 against 20+.
- Dependencies: none against ~25.
- Page scripts: one signed asset, read once, against 54 scripts with per-origin installation.
- The strip, the download pipeline (MediaStore with a pending row and a compression step with its own
  validation) and the restore-by-post anchor have no equivalent in their tree.
