# FaceTop 1.8.5 (vc59) — the report says which site, and the resume path is watched

1.8.4 did not fix the black screen after coming back from WhatsApp. This build does not claim a cause
it cannot prove. It makes the next report answer the questions in one round, and it fixes the two
things on the resume path that are wrong on their own.

## The report now says where he was

`copyReport()` starts with:

    url=<host><first 24 chars of the path> pause=<host he left from> resume=<host he came back to>
    resume[arm=N fire=N dead=N reload=N]

and the page probe at the end gained `live[host=… path=… realvis=… rs=… y=… sh=… ih=… fbc=… vids=…]`.

`realvis` is the page's **real** `visibilityState`, read through clean.js's saved original getter -
the page's own `document.visibilityState` is spoofed to `visible` by the keep-my-place setting, so it
can never answer this. `fbc` says whether clean.js is installed on the document that is on screen.
`sh` and `ih` say whether the page can scroll at all, and `y` where it is.

`hosts=0[]` in the last two reports was the wrong number to read: it counts hosts that are not
Facebook's that the page has *requested* since launch, not the site he is on. The new `url=` field
answers the question directly.

## Two fixes on the resume path

1. **The fallback scroll can no longer move a page off its own content.** `resumeFallback()` in
   `clean.js` now does nothing when the document does not scroll (`scrollHeight - innerHeight < 40`)
   and clamps the target to the end of the page. Before, it did `scrollTo(0, y / h * now)` with a
   pixel saved from a different document, which on a page that does not scroll leaves the viewport
   looking at nothing - the app's dark surface. Two new cases in `tools/restore-harness.js` pin this
   (33/33 pass).
2. **A page that stopped answering is reloaded, once.** `probeAlive()` runs on the return from
   another app: it sends the literal `1` and waits 1.5 s. If the answer never comes, the app is still
   in front, the page has not changed under it, and the page is not loading, then the page is not
   running - a WebView can come back from the background holding a frozen renderer, which draws
   nothing and answers nothing. It reloads once with the saved place armed (`restore=resume/reload`),
   so he lands where he was instead of on a black screen. A page that answers is never touched, which
   is the rule that stopped the reloads he complained about. `resume[dead=N reload=N]` in the report
   says whether it fired.

Also: `Cfg.isFacebook` and `Recovery.isFacebookUrl` are now one rule over one host list
(`hostOf()` is the parser), and `web.invalidate()` is asked for on resume, which costs nothing when
the WebView is already drawing.

## What to look for in the next report

- `url=` - which site. If it is not a Facebook host, the page layer is not the story.
- `resume[dead=… reload=…]` - if `dead` went up, the renderer really was frozen and the reload is the
  recovery; if `dead=0` and the screen was still black, the page was alive and drawing nothing, and
  the next lever is the surface itself (`web.onPause()`/`onResume()` and the renderer priority
  policy), not the page.
- `live[realvis=… fbc=…]` - whether the page thinks it is hidden, and whether clean.js is even in the
  document that is on screen.
- `restore=` - `resume/pending` with `fire` counting up means the script was sent and never answered,
  which is the frozen-page case; `resume/fallback` means the restore ran and the post was not found.

## Not tested

No device. Nobody has left for WhatsApp and come back with this build.
