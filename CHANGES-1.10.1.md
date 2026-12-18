# FaceTop 1.10.1 (vc75)

The page layer now runs at **document start** instead of at `onPageFinished`. This is the one
structural idea taken from reading Faceboost's tree, and it is the answer to the rest of «بطء».

## What was wrong

`clean.js` was sent to the page only after the page had finished loading. By then Facebook had built
and painted the feed, so every rule - hiding, the zoom, the row centring - landed on a page already on
screen: the feed was restyled in front of him on every load, which is a visible flash and a real cost
on a mid-range phone.

## What changed

- `installPageScript()` registers `window.__fbcCfg=…;` + the whole of `clean.js` with
  `WebViewCompat.addDocumentStartJavaScript`, for Facebook's and Messenger's own origins only
  (`https://facebook.com`, `https://*.facebook.com`, `https://messenger.com`, `https://*.messenger.com`).
  The config goes in the same script because `clean.js` reads its settings once, at start; a settings
  change replaces the script and reloads the page, which is what saving settings already did.
- The late injection stays as the fallback for a WebView without `DOCUMENT_START_SCRIPT` (below Chrome
  87). It now asks the page `!!window.__fbc5` first, so the 50 KB is not sent on every page load for
  nothing.
- Three guards in `clean.js`, because document start is a different world:
  - **No document element yet** (older WebViews): the pass waits for `readystatechange` or a 0 ms
    timeout and then boots, instead of half-running. A throw at this point would leave the page with
    no rules at all - worse than running late.
  - **No head yet**: the stylesheet hangs off the document element (it still applies) and moves into
    the head on the first `readystatechange`.
  - **An iframe**: the script is installed in every frame on the origin, so a frame that is not the
    top window returns at once - no second scan, no second tick, no strip on someone else's document.

## Is it stable? What was actually checked

A new harness, `document-start-harness.js`, runs the whole of `clean.js` against a fake document and
passes 14/14:

- document start with **no head and no body** does not throw, boots, creates the stylesheet, attaches
  it to the document element, and the stylesheet carries the `touch-action` and `text-size` rules;
- **no document element at all** does not throw, does not boot, asks to be woken once, and boots when
  the element appears;
- **an iframe** does not throw, runs no pass, creates no stylesheet;
- **installed twice** (a settings change re-registers, then the page loads) creates one stylesheet,
  not two;
- **no config at all** does not throw and still installs the unconditional stylesheet.

That is a proof about the startup path only. It is not a device.

## Also in this build

Nothing else. The strip gate and the hidden comment composer from 1.10.0 are unchanged.

## Checks

`bar-zoom` 53/53, `composer` 10/10, `document-start` 14/14, `center-row` 33/33, `collect` 25/25,
`fit-oscillation` 19/19, `fit-valve` 13/13, `reel-height-tick` 18/18, `reel-size` 13/13, `scan` ALL
PASSED, `video-path-caption` 24/24, `visibility` 14/14. `restore`: 28 passed, 0 failed, but the
harness does not reach its own exit (a pending timer); it is the same before and after this change.

## Not verified on a device

- That the page is no longer restyled after paint - the whole point - has not been seen on the phone.
- That `addDocumentStartJavaScript` accepts these origins on his WebView. If it refuses, the catch
  leaves the handler null and the old late injection takes over, so the app behaves exactly as it did
  in 1.10.0. The report shows which path ran: `layer=doc-start` or `layer=late`.
