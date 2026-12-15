# FaceTop 1.9.4 (vc68)

## Coming back to the page he was reading, not the feed

A cold return - Android killed the process while he was in WhatsApp - always reloaded the home feed. The
saved post was found again inside it, but a reel, a video or a profile was simply gone.

- The page URL is now remembered (`lastUrl` in preferences, Facebook pages only, never a link shim), and
  a cold return loads **that** page instead of the feed.
- If it does not commit within 12 s, or its main frame errors, the feed is loaded once, silently, with no
  error panel in between. Never twice: one fallback per return.
- The existing restore (the post and the scroll offset) still runs on top of whichever page loaded.
- Report: `cold[same-ok|home-ok|same-fail->home|-]`.

Twelve seconds rather than five: a cold Facebook load on mobile data can take longer than a warm one, and
falling back while his page was still coming would lose exactly the place this change exists to keep.

## The app's own log, because a killed process leaves nothing behind

`onRenderProcessGone` cannot fire when the whole process is killed, and a report taken afterwards has lost
everything the previous process knew. So the app now writes its own small log.

- File: `files/face.log` in the app's private storage, capped at 60 KB, keeping the newest half when it
  grows. Every line is appended and flushed immediately, so a kill costs at most the line being written.
- It records: process start with a launch id and version code, every pause and resume with the page URL,
  whether the return was cold and which URL was chosen, the cold-URL fallback, a renderer loss, and the
  outcome of the cold restore. No page content, no identifiers beyond the URL, nothing leaves the phone
  except when he shares the file himself.
- Menu: **«مشاركة السجل»** hands him the file through the share sheet (a FileProvider content URI, not
  exported). The report also carries `log[n=<lines>]`.

## Tested

`assembleRelease test`: BUILD SUCCESSFUL, 104 JVM tests, 0 failures (including the menu mapping, now five
doors). Harnesses: restore 34/34, bar-zoom 46/46, center-row 33/33, scan ALL PASSED.

## Not tested

No device: no cold return has been seen with this build, so `cold[...]` and the log have never been
written by a real kill. Whether the remembered page comes back depends on Facebook accepting the URL in a
fresh process with the same cookies - if it does not, the fallback to the feed is the behaviour he had
before, so the worst case is the old behaviour plus a silent 12 s wait.
