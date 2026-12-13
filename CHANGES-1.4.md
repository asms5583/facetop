# FaceTop 1.4 (versionCode 34)

A review of 1.3 followed by the fixes that matter for his three priorities (getting back after
leaving the app, video and image download, how accurately ads are hidden). Same package
`com.ahmed.fbclean5`, same signing key (debug certificate, SHA-256 `d944bbd9…53cfc6`), same four
permissions, so it installs over 1.3 and keeps the Facebook session and settings. As before, the
certificate is a debug identity: sideload only, and whoever holds the keystore can sign an update
that installs over the app. The keystore is not in this package or the source.

## What changed

1. **Saved place was sometimes a stale post** (getting back). The app remembers the top post by its
   link. Photo posts, shared posts, group permalinks and `/share/p/` posts had no recognised link, so
   nothing was saved for them and the saved place stayed on an older post far above. Those links are
   now recognised, and a post with no usable link is passed over for the next one down.
2. **Late "Sponsored" labels** (ad accuracy). Each post was judged once, when its text first
   appeared. Facebook draws the "Sponsored" label and the follow button of a suggested post a moment
   later, so those posts passed for good. A post is now judged again up to three more times, at least
   1.5 s apart, and a hidden post is never looked at again.
3. **Back from a video** (speed). Back loaded the whole home page again. When the feed is still in
   the history just behind the video, back now steps to it. If anything else is in between (a profile,
   a group) the old behaviour stays and the home page is loaded.
4. **Pick list first** (his 60.9 s case). When the picker could not identify the video, 1.3 showed the
   list of single files with sound before the pick list whenever any existed, and that list shows no
   length. The pick list (length, quality, the row near the on-screen length marked) now comes first.
5. **Redirects** (safety). A redirect from a Facebook link could lead the download to any host; only
   the first link was checked. Every hop is now checked, a loop ends, and a refused link is not retried.
6. **Finished downloads are kept until used.** A merge that failed after both halves downloaded cost
   the whole download again, because the size note was deleted. A finished half is now reused, even if
   its signed link has expired, and removed once the video is saved.
7. Report line starts "FaceTop report 1.4".

## Tests

53 unit tests per variant (41 in 1.3, 12 new: redirect to another host, redirect inside the host,
redirect loop, finished file reused after expiry, discard, and the back-step rule). Six JavaScript
harnesses in `tools/`: bar-zoom 16/16, fit-valve 10/10, reel-height-tick 17/17, reel-size 13/13,
restore 13/13 (2 new), scan 10/10 (new). The new tests were run against the 1.3 code first and failed
there.

## Not tested, only his phone can say

Everything that runs inside Facebook's real page or the real WebView: whether late ads are now caught,
whether back lands on the feed instantly, whether the saved place is now the right post.

## Looked at and left alone

Page injection at first paint (earlier ad hiding and restore): earlier versions had black screens from
hiding at load, and it cannot be tested here. Fullscreen row at a fixed height above the bottom:
Facebook's seek bar position is unknown. Larger copies of feed images: the links are signed, so a
changed link would be refused. Bridge exposure to other frames: it exposes no download method.
targetSdk stays 34.
