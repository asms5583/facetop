# Lessons: FB Clean 5 Side (5.22 → 5.27)

What each failure taught, and the rule that stops it coming back. Written after 5.27, before any
further change, so the next rule is made against the whole picture.

## 1. A rule that cannot tell its own write from Facebook's will undo it forever

5.25 grew the player height, then tested "is it tall enough?" against the height it had just written.
The box measured exactly the target, the test said "already fine", and it undid the write. The next
800 ms tick applied it again. His phone showed a player that jumped every 800 ms, and the audio cut
out because each undo hands the element back to Facebook, which re-lays-out and re-renders.

**Rule:** a rule that runs on a timer never tests the page against its own output. It remembers what
it wrote (`__fbcFit`, `__fbcH` with the original value) and tests *that it is still there*, not
whether the page looks right. "Already fine" means "we did not write this and Facebook's own value is
acceptable", never "the number equals the number we chose".

## 2. Writing layout on Facebook's wrappers makes Facebook switch to its small player

5.25 forced heights on the containers around the video. Facebook answered by rendering its compact
variant: a small video with a like/comment/share rail beside it, which is the geometry he kept
reporting. The containers are Facebook's flex layout; forcing their height changes what Facebook
thinks it has room for.

**Rule:** write on the element that renders the content (the `<video>`), and on nothing above it
except, in the width fit only, allowing a wrapper to *grow* (`width: max-content`) so the grown
player is not clipped. Never write a height, a max-height, or a flex property on an ancestor of the
video.

## 3. One bad write can disable a whole feature for the rest of the page

`__fbcBad` was set whenever the box search failed (`nobox`), which happened as soon as the height
rule made the video taller than its wrappers. The width fit then refused that video forever, on
every later tick, so the reel player stayed at Facebook's 144 px even after the height rule was
fixed. The flag outlived the condition that caused it.

**Rule:** a give-up flag is a last resort, set only after the rule has actually tried and failed
(`tries` exhausted), never on a condition that another rule can cause and cure. Prefer a per-pass
retry budget that resets when the geometry changes, and make the report line say which rule gave up
and why (`fitwhy=`), so a stale flag is visible in his report instead of invisible.

## 4. A tolerance is not a decision

The width fit grew the player to 278, the safety valve measured the grown box at 357 px on a 360 px
screen, and the shift that exists for exactly that case was gated `tw <= innerWidth - 4` (356). One
pixel. The shift was skipped, the refit could not help (a 1 px overflow cannot be refit away: the
solved zoom comes out slightly *larger* than the current one), so it undid the fit and marked the
video `too-wide`. That is the 3 seconds of movement he described, and then a permanently small
player.

**Rule:** geometry decisions compare against the real boundary (the screen edge), and tolerances are
for noise, not for whether an action is allowed. When a value can legitimately land within a few
pixels of a limit, the gate is `<= limit` and the *placement* absorbs the difference (centre it),
rather than the action being refused. And when a guard has several constants, they move together:
centring a 357 px player puts its left edge at 1.5, so a `left < 2` guard would fire on the next tick
and undo what the shift just fixed.

## 5. A single-shot check cannot see a loop

Both the 5.25 oscillation and the 144 px poisoning passed single-call checks. They only appear when
the same rule runs again on the next tick, against a page the previous run changed.

**Rule:** anything that runs on the 800 ms tick is proven by a multi-tick simulation (20+ ticks)
against the real function, not by one call. The harness models what the page does between ticks
(Facebook re-laying-out, resetting a value, replacing a subtree), and asserts on *what the code
writes over time*: no write on a steady tick, no apply/undo pair, and a give-up that stays given up.

## 6. What the harness has to model

Learned from building `fit-valve-harness.js` (which reproduces 5.26's `too-wide tw=357` exactly, 4/10,
and passes 5.27 10/10):

- cut the real functions out of `clean.js` rather than reimplementing them, so the harness tests the
  shipped code;
- model the page's own behaviour, including the parts that matter to the rule (a `zoom` that scales
  the child, a `transform` that moves the box, `object-fit: contain` that makes the picture smaller
  than the element);
- assert on writes, not on "it looks right": the number of writes on a steady tick is part of the
  contract.

## 7. His report line is the specification

Every rule so far was decided by a number in his `page[...]` line: `fitwhy=`, `visible=`, `pic=`,
`vg=`, `zh=`, `tw=`. The line is written by `__fbcMeasure`, and a new rule is only reviewable if the
line can show its outcome. So: add the measurement before adding the rule, and keep the vocabulary
of the line stable across versions so two reports can be compared directly.

## 8. A style value is page px, a rect is screen px

Learned from 1.1's first report: `barTop=659` (what the code wrote) against `bar=106,507,...` (what
it rendered) on a page with `zh=0.77`. 659 x 0.77 = 507. `getBoundingClientRect` and `innerHeight`
report after the page zoom; a style value is written before it. The height rule had this right
(`hpx = target / zh`); `barTick` did not, so on any zoomed page the button row sat 23% too high, over
the video instead of under it, which is the one place its own comment says it must never be.

- Divide at the moment of writing, and keep the clamp in the same space as the number it clamps.
- Check both numbers in the same report: the written value and the rect. If they disagree by exactly
  the zoom, that is this bug and nothing else.
- `tools/bar-zoom-harness.js` models the rule (`rect = style * zoom`), so it reproduces 1.0's 507.4
  and passes 1.1's 659.

## 9. A refusal is not a download, and a counter must tell them apart

His 1.1 report read `dl=0/0/0KB` while the download button did nothing at all. The counter only counted
resumes and retries, so "never started", "started and finished cleanly" and "started and failed" all
printed the same three numbers. A diagnostic that cannot separate the states it is meant to explain is
worse than none, because it reads as evidence.

- Count the beginning and the end of the action, not only its interesting middle.
- When a rule can decline to act (`Pick.choose` returning `by=none`), the report must carry the input
  that made it decline (`durs=`) and the near-misses (`new=`), or the next step is guesswork.
- A tie is not a decision. Three reels of the same length with no live segment stayed undecided in
  1.1, and the fix was not a wider tie-break but a second signal: which one asked for bytes last, by a
  margin wide enough (2 s) that jitter cannot flip it.
- A refusal dialog with a «تقرير» button is how the pick line reached us at all: when the user sends a
  report after a button "did nothing", the report itself may be the proof of which refusal ran.

## 10. Never package a build you did not identify

- `assembleRelease` can be killed by a shell timeout mid-build, leaving the previous APK sitting in
  `app/build/outputs/apk/release/`. On 2026-12-09 a combined `test assembleRelease` timed out, the old
  vc40 APK stayed on disk, and it was copied into the zip and hashed before the mismatch surfaced.
- Before copying, zipping or uploading, read the APK itself: `aapt dump badging <apk> | grep ^package`
  and compare `versionCode` with `build.gradle.kts`, plus `apksigner verify --print-certs` for the
  signer (d944bbd9…) and `uses-permission` for the four allowed ones.
- Run the long gradle step on its own with its own timeout and confirm exit 0 first. A green result
  from a *previous* invocation is not a green result for this one.

## 11. A strip that moves is a strip that asked the wrong question

His 12 December report on 1.7: the fullscreen button and the two beside it were in the wrong place,
they appeared in the feed, vanished inside a video page, and grew and shrank a few times before they
settled. Four causes, all in the page layer, and four rules that outlive this strip.

- **"Is there a video on the screen?" must be answered by the video, never by the page's shape.** The
  strip's only gate was `isReel()`: the `/reel` path, or a guess built from the video's width, its
  aspect ratio and whether one of its ancestors was `position:fixed`. That guess said yes to an
  ordinary full-width portrait post in the feed and no to a landscape video on a video page, so one
  rule both over-showed and under-showed. What the strip needs is the fact itself: the largest
  visible video, and how much of the screen it covers. `isReel()` stays for the features that really
  are reel-only (the caption lift, the width fit); anything that just follows the picture asks the
  picture.
- **A px written into a style is page px; a rect is screen px - every dimension, not just the
  position.** The strip's `top` and `left` were divided by the page zoom and its `width`, `height`,
  button size and radius were not. Below 100% page zoom that shrinks the strip while the placement
  math keeps aiming at a size it no longer has, and `pageZoom()` clears the zoom on `/reel` paths, so
  crossing feed and player changes the zoom under it: the buttons visibly grow and shrink. LESSONS §8
  was the same mistake on the position axis; this is the size axis. Divide at the moment of writing,
  and re-write when the zoom changes.
- **A tick that runs every 800 ms must write nothing when nothing changed.** Facebook's own player
  row was re-written on every tick after the first move - ten properties, a measure, then a
  correction - because the guard asked "was this element seen before" instead of "is its value
  different". Two or three groups meant four to eight forced layouts a tick, and any write that lands
  while Facebook is rendering is a visible jump. Guard on the stored value.
- **One rule, one owner.** Three writers followed the same picture: the strip, the lifted caption
  (translated by the player's height) and the width fit (which re-applied zoom up to three times and
  ran every other tick). Each apply changed the input of the others, so the layout converged over two
  or three visible steps instead of landing once. A fourth feature that follows the video must read
  what the existing ones settled on, not move the picture again.
- **A target picked by "largest area" can change between ticks.** With a second video preloading, the
  largest-area choice alternates and the strip hops between two pictures. Pick once, keep it while it
  is still on screen, and re-pick only when it leaves.

## 12. What Faceboost's tree taught us, without taking a line of it

From reading `Ufoex/Faceboost` at `v1.2.25` (GPL-3.0) for the comparison in `FACEBOOST-STUDY.md`.
Ideas and rules only; no code was copied, and none may be without putting the whole app under GPL.

- **Page scripts come from the signed APK, and nothing else.** They used to fetch theirs from `main`
  on GitHub at launch and removed it, because anyone who could push to `main` could then run code
  inside every user's logged-in Facebook page. Any future "update the script without a build" idea
  is dead on that argument alone.
- **One page script must not be able to stop the others.** They wrap each script in its own
  `try/catch` after `adblock.js` failing on a photo took the download and copy buttons with it. Our
  `clean.js` is a single file: a throw at its top level stops every section after it, including the
  bridge. Each independent block needs its own guard.
- **A renderer that dies twice in a minute is telling you the page is the killer.** Their recovery
  keeps the page on the first loss and opens home on a second loss within 60 s; we reload the same
  page every time. A reload loop he has to watch is worse than landing on the feed once.
- **Only real connection errors deserve an error screen.** `ERR_FAILED` during Facebook's own start
  redirect is normal, and they learned it the hard way: their dialog took the page away with the
  WebView. We currently show our panel on any main-frame error except an abort.
- **Retry when the connection comes back, not when a network exists.** Edge-trigger it once per
  outage (offline -> validated online), or a page that failed for another reason is retried forever.
- **An in-app installer is not a safety feature.** Theirs downloads the first asset of a remote
  release with no hash or signature check; the only real protection is Android refusing an update
  signed by a different key. Knowing a newer version exists is the useful half, and it costs no
  permission.
- **Set the security-relevant WebView settings explicitly**, even where they are the current default,
  so a library or an OS update cannot widen them unnoticed: file access off, safe browsing on,
  geolocation off, `file://` access off.
- **A blocklist's shape matters more than its length**: plain text, an explicit exception rule, a hard
  rule that first-party Facebook is never blocked, and a bundled copy as the floor. A remote refresh
  of that list is a channel into the app that we do not sign, so it needs his explicit yes.

## 13. A View invalidate is not a frame, and a lifecycle counter is not a load counter

vc45 answered a black screen with one `WebView.invalidate()` on the next animation frame. It ran on
three resumes and then four, and the screen stayed black. The reason is structural: a WebView's pixels
come from its renderer, so a View invalidate can only repaint the last frame the renderer produced. It
cannot make the renderer produce a new one. If the symptom is "no new frame", the call to reach for is
the one that lets the frame pipeline run again (`dispatchWindowVisibilityChanged(VISIBLE)`), not a
redraw of the View.

The same build added `viewVis` as proof the redraw had run on a visible view, and read it inside the
same `postOnAnimation` callback that did the invalidate. That callback runs in the animation phase,
before the traversal that dispatches window visibility, so the field could only ever report the
pre-resume value. A probe whose answer is fixed before it runs is worse than no probe: it looks like
evidence.

Counters: `create`/`rend`/`bg` say what happened to the screen and the process. None of them says a
document was replaced, and every one of them restarts at zero after a process death. So `rend=0` never
rules out a reload. Count the loads themselves (`onPageStarted`/`onPageFinished`), count each place
that starts a navigation by name, and record how old the document is - otherwise a reload is invisible
in the report and every diagnosis is a guess.

And the one that cost the most: every navigation the app starts fires the page's own `beforeunload`
guard. Facebook registers one while a draft is unsaved, so a reload becomes a "changes you made may not
be saved" dialog. Answer "stay" and the navigation is cancelled - and if the app hid its own error
panel before the reload, it is now sitting on a dark WebView with nothing coming. Clear the guard
before a navigation we chose, and never hide a recovery surface until the load has actually started.

And the crash that cost a build: `shouldInterceptRequest` runs on an interception thread, not the UI
thread. A WebView call from there (`getUrl()` included) crashes the app. Anything that callback needs
from the WebView has to be copied onto a `@Volatile` field on the UI thread first - and it is worth a
comment at the call site, because the next counter will want the same thing.

And one that cost a feature: an `intent://` navigation is not a page load. Holding it for a
`beforeunload` answer and releasing it afterwards does not deliver it - WhatsApp never opened. Taking a
dialog over means owning the answer for every navigation the page can start, including the ones the app
uses to hand off to another app. Count a guard; do not answer it.

## 14. A measurement that only runs in one branch is not a measurement

The `img[...]` block that was written for "the photo comes out cut" sat inside the video branch of
`__fbcMeasure`, so every report from a post with a photo and no video - which is most of them - carried
no numbers at all. A diagnostic placed where the bug was reported is not the same as a diagnostic
placed where the bug happens.

**Rule:** a measurement goes where it is always reached, and the report says which branch produced it
(`set=1` for the settings route, `cut=1` for a box past the screen). If a number cannot be printed on
the page the complaint is about, the next step is to move the probe, not to guess.

## 15. A meta that is not in the head is not a rule

The page scale was a viewport meta written at document start, before there is a `<head>`, so it was
appended to `<html>` and never read. Nothing failed, nothing logged: the levels simply did nothing for
six builds, and the only trace was a number in his report that did not match the setting (`pz=95` with
`inner=360`).

**Rule:** a document-level element that the browser reads at parse time (`<meta name=viewport>`,
`<base>`, a preload link) is written into `<head>` and moved there when the head appears - and the
harness models a document that starts without one. And an explicit `initial-scale=1` is not a no-op:
it holds the scale at 1, so a wider layout runs off the screen instead of being fitted to it. Write
the width alone when the point is to fit.
